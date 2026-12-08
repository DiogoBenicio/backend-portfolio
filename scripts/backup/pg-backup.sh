#!/usr/bin/env bash
# Backup lógico diário do Postgres (nps_db e weather_db) para o OCI Object Storage.
# Roda no host da VM via systemd timer (portfolio-pg-backup.timer). Sem segredo:
# o rclone autentica por instance principal. Qualquer falha => código != 0.
#
# Variáveis (EnvironmentFile=/etc/portfolio-backup.env no unit):
#   BACKUP_BUCKET, BACKUP_NAMESPACE, BACKUP_REGION, BACKUP_COMPARTMENT_OCID
# Overrides (testes/dev):
#   COMPOSE_FILE      (padrão /portfolio/docker-compose.yml)
#   BACKUP_DIR        (padrão /var/backups/portfolio)
#   BACKUP_REMOTE_BASE destino rclone completo (ex.: /tmp/remoto); dispensa as variáveis BACKUP_*
#   RCLONE_BIN        (padrão rclone)
#   BACKUP_DATE       AAAA-MM-DD (padrão: hoje em UTC)
#   PG_USER           (padrão nps_user)
set -euo pipefail

COMPOSE_FILE="${COMPOSE_FILE:-/portfolio/docker-compose.yml}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/portfolio}"
RCLONE_BIN="${RCLONE_BIN:-rclone}"
PG_USER="${PG_USER:-nps_user}"
BACKUP_DATE="${BACKUP_DATE:-$(date -u +%F)}"
DATABASES=(nps_db weather_db)

log() { printf '%s pg-backup: %s\n' "$(date -u +%FT%TZ)" "$*"; }
die() { log "ERRO: $*"; exit 1; }

dc() { docker compose -f "$COMPOSE_FILE" "$@"; }

if [[ -z "${BACKUP_REMOTE_BASE:-}" ]]; then
  : "${BACKUP_BUCKET:?BACKUP_BUCKET não definido}"
  : "${BACKUP_NAMESPACE:?BACKUP_NAMESPACE não definido}"
  : "${BACKUP_REGION:?BACKUP_REGION não definido}"
  : "${BACKUP_COMPARTMENT_OCID:?BACKUP_COMPARTMENT_OCID não definido}"
  # Remoto rclone definido só por ambiente: nada é gravado em disco.
  export RCLONE_CONFIG_PGBK_TYPE=oracleobjectstorage
  export RCLONE_CONFIG_PGBK_PROVIDER=instance_principal_auth
  export RCLONE_CONFIG_PGBK_NAMESPACE="$BACKUP_NAMESPACE"
  export RCLONE_CONFIG_PGBK_COMPARTMENT="$BACKUP_COMPARTMENT_OCID"
  export RCLONE_CONFIG_PGBK_REGION="$BACKUP_REGION"
  BACKUP_REMOTE_BASE="pgbk:${BACKUP_BUCKET}"
fi

command -v "$RCLONE_BIN" >/dev/null 2>&1 || [[ -x "$RCLONE_BIN" ]] || die "rclone não encontrado ($RCLONE_BIN)"

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"
WORK="$(mktemp -d "$BACKUP_DIR/run.XXXXXX")"
trap 'rm -rf "$WORK"' EXIT

: > "$WORK/manifest.txt"
for db in "${DATABASES[@]}"; do
  out="$WORK/$db.dump"
  log "pg_dump $db"
  dc exec -T postgres pg_dump -U "$PG_USER" -Fc "$db" > "$out" || die "pg_dump falhou em $db"
  [[ -s "$out" ]] || die "dump vazio de $db"
  # Valida o índice do dump (rápido, dentro do container).
  dc exec -T postgres pg_restore -l < "$out" > /dev/null || die "dump de $db ilegível (pg_restore -l)"
done

# Manifesto com contagens no momento do backup; o test-restore compara com elas.
n_nps="$(dc exec -T postgres psql -U "$PG_USER" -d nps_db -tAc 'SELECT count(*) FROM "NpsResponse"' | tr -d '[:space:]')" \
  || die "contagem de NpsResponse falhou"
n_weather="$(dc exec -T postgres psql -U "$PG_USER" -d weather_db -tAc 'SELECT count(*) FROM weather_data' | tr -d '[:space:]')" \
  || die "contagem de weather_data falhou"
printf 'nps_db NpsResponse %s\nweather_db weather_data %s\n' "$n_nps" "$n_weather" > "$WORK/manifest.txt"

targets=("daily/${BACKUP_DATE}")
# Domingo (UTC): também uma cópia semanal.
if [[ "$(date -u -d "$BACKUP_DATE" +%u)" == "7" ]]; then
  targets+=("weekly/$(date -u -d "$BACKUP_DATE" +%G-W%V)")
fi

for prefix in "${targets[@]}"; do
  for f in nps_db.dump weather_db.dump manifest.txt; do
    log "upload $f -> $prefix/"
    "$RCLONE_BIN" copyto "$WORK/$f" "${BACKUP_REMOTE_BASE}/${prefix}/${f}" --checksum --retries 3 \
      || die "upload de $f para $prefix falhou"
  done
done

log "ok: ${targets[*]}"
