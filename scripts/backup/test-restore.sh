#!/usr/bin/env bash
# Teste de restauração do backup lógico do Postgres.
# Restaura o dump mais recente num container postgres:15-alpine TEMPORÁRIO e roda consultas de sanidade.
#
# RODE FORA DA VM DE PRODUÇÃO (máquina do operador ou CI): a VM tem 1 GB e os containers
# permanentes já somam 900 MB de limite; com SO, Docker e cache não sobra margem para este teste.
# O script recusa rodar com pouca memória disponível (FORCE=1 ignora, por sua conta e risco).
#
# Uso:
#   test-restore.sh --dir <pasta>   # pasta com nps_db.dump, weather_db.dump e manifest.txt
#   test-restore.sh                 # baixa o mais recente de daily/ via rclone (ver abaixo)
#
# Modo rclone: defina BACKUP_REMOTE_BASE (ex.: pgbk:portfolio-pg-backups) e a config do remoto
# (~/.config/rclone/rclone.conf do operador com provider user_principal_auth, ou RCLONE_CONFIG_*).
# Instance principal só funciona dentro da VM; fora dela use a chave de API do operador.
#
# Variáveis: RCLONE_BIN (rclone), TOLERANCE_PCT (5), PG_IMAGE (postgres:15-alpine), FORCE (0),
#            CONTAINER_NAME (padrão pgrestore-test-$$; usado só pelos testes)
set -euo pipefail

RCLONE_BIN="${RCLONE_BIN:-rclone}"
PG_IMAGE="${PG_IMAGE:-postgres:15-alpine}"
TOLERANCE_PCT="${TOLERANCE_PCT:-5}"
MIN_AVAILABLE_MB=300
CONTAINER="${CONTAINER_NAME:-pgrestore-test-$$}"
PG_USER=nps_user
SRC_DIR=""
TMP=""

log()  { printf '%s test-restore: %s\n' "$(date -u +%FT%TZ)" "$*"; }
fail() { log "FALHA [$1]: $2"; exit 1; }

while [[ $# -gt 0 ]]; do
  case "$1" in
    --dir) SRC_DIR="${2:?--dir exige um caminho}"; shift 2 ;;
    *) fail args "argumento desconhecido: $1" ;;
  esac
done

cleanup() {
  docker rm -f -v "$CONTAINER" >/dev/null 2>&1 || true
  [[ -n "$TMP" ]] && rm -rf "$TMP"
}
trap cleanup EXIT

if [[ "${FORCE:-0}" != "1" && -r /proc/meminfo ]]; then
  avail_mb=$(( $(awk '/MemAvailable/ {print $2}' /proc/meminfo) / 1024 ))
  (( avail_mb >= MIN_AVAILABLE_MB )) \
    || fail memoria "só ${avail_mb} MB disponíveis (< ${MIN_AVAILABLE_MB}); isto é a VM de produção? Rode na máquina do operador."
fi

TMP="$(mktemp -d)"
chmod 700 "$TMP"

if [[ -z "$SRC_DIR" ]]; then
  : "${BACKUP_REMOTE_BASE:?defina BACKUP_REMOTE_BASE ou use --dir}"
  listing="$("$RCLONE_BIN" lsf --dirs-only "${BACKUP_REMOTE_BASE}/daily/")" \
    || fail download "não foi possível listar ${BACKUP_REMOTE_BASE}/daily/"
  latest="$(printf '%s\n' "$listing" | sort | tail -n1 | tr -d '/')"
  [[ -n "$latest" ]] || fail download "nenhum backup em ${BACKUP_REMOTE_BASE}/daily/"
  log "dump mais recente: daily/$latest"
  "$RCLONE_BIN" copy "${BACKUP_REMOTE_BASE}/daily/${latest}" "$TMP/dump" || fail download "rclone copy falhou"
  SRC_DIR="$TMP/dump"
fi

for f in nps_db.dump weather_db.dump manifest.txt; do
  [[ -s "$SRC_DIR/$f" ]] || fail arquivos "ausente ou vazio: $SRC_DIR/$f"
done

PGPASS="$(head -c 24 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 24)"
log "subindo container temporário $CONTAINER (--memory 96m, sem portas publicadas)"
docker run -d --name "$CONTAINER" --memory 96m --network none \
  -e POSTGRES_USER="$PG_USER" -e POSTGRES_DB=nps_db -e POSTGRES_PASSWORD="$PGPASS" \
  "$PG_IMAGE" -c shared_buffers=16MB -c max_connections=5 >/dev/null \
  || fail container "docker run falhou"

ready=0
for _ in $(seq 1 60); do
  if docker exec "$CONTAINER" pg_isready -U "$PG_USER" -d nps_db -q 2>/dev/null \
     && docker exec "$CONTAINER" psql -h 127.0.0.1 -U "$PG_USER" -d nps_db -tAc 'SELECT 1' >/dev/null 2>&1; then
    ready=1; break
  fi
  sleep 1
done
(( ready )) || fail container "postgres temporário não ficou pronto"

# Remove só espaços nas pontas (preserva o espaço interno de timestamps).
psql_db() { local db="$1"; shift; docker exec "$CONTAINER" psql -U "$PG_USER" -d "$db" -tAc "$@" | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//'; }

docker exec "$CONTAINER" psql -U "$PG_USER" -d nps_db -qc 'CREATE DATABASE weather_db' \
  || fail weather_db "criação do banco falhou"

for db in nps_db weather_db; do
  log "pg_restore $db"
  docker cp "$SRC_DIR/$db.dump" "$CONTAINER:/tmp/$db.dump" || fail "$db" "docker cp falhou"
  # Bancos vazios; --exit-on-error torna dump truncado/corrompido uma falha.
  docker exec "$CONTAINER" pg_restore -U "$PG_USER" -d "$db" --exit-on-error "/tmp/$db.dump" \
    || fail "$db/pg_restore" "restauração falhou (dump corrompido ou truncado?)"
done

declare -A TABLE_OF=( [nps_db]='"NpsResponse"' [weather_db]='weather_data' )
declare -A LAST_OF=(
  [nps_db]='SELECT max("createdAt") FROM "NpsResponse"'
  [weather_db]='SELECT max(timestamp) FROM weather_data'
)

while read -r db table expected; do
  [[ -n "${db:-}" ]] || continue
  got="$(psql_db "$db" "SELECT count(*) FROM ${TABLE_OF[$db]}")" || fail "$db/contagem" "consulta falhou"
  last="$(psql_db "$db" "${LAST_OF[$db]}")" || fail "$db/ultima-leitura" "consulta falhou"
  log "$db.$table: restauradas=$got manifesto=$expected ultima=$last"
  (( got > 0 )) || fail "$db/contagem" "tabela $table vazia após restauração"
  min=$(( expected * (100 - TOLERANCE_PCT) / 100 ))
  (( got >= min )) || fail "$db/contagem" "$got linhas < mínimo $min (manifesto $expected, tolerância ${TOLERANCE_PCT}%)"
  [[ -n "$last" ]] || fail "$db/ultima-leitura" "sem data da última linha"
done < "$SRC_DIR/manifest.txt"

log "OK: os dois bancos restauraram e passaram nas consultas de sanidade"
