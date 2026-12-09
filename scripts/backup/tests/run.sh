#!/usr/bin/env bash
# Suíte de testes de pg-backup.sh e test-restore.sh (runner bash, sem dependência nova).
# Usa um Postgres descartável em container (prefixo bkp-test-, sem volume nomeado, sem portas)
# e um remoto rclone do backend `local` definido por RCLONE_CONFIG_BKPTEST_* (sem credencial OCI).
# Requisitos: docker (+compose v2). rclone: usa o do PATH ou, na falta, a imagem rclone/rclone.
# Uso: bash scripts/backup/tests/run.sh
set -uo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BK="$(cd "$HERE/.." && pwd)"
PG_IMAGE="${PG_IMAGE:-postgres:15-alpine}"
RCLONE_IMAGE="${RCLONE_IMAGE:-rclone/rclone:1.76.0}"
SUFFIX="$$"
PROJECT="bkp-test-$SUFFIX"
PG_CONTAINER="bkp-test-pg-$SUFFIX"
RESTORE_CONTAINER="bkp-test-restore-$SUFFIX"
T="$(mktemp -d)"
chmod 755 "$T"
mkdir -p "$T/tmp" "$T/remote" "$T/bkdir"

PASS=0; FAILED=0
DC=()
cleanup() {
  # Só o projeto de teste bkp-test-$$ (tmpfs, sem volume nomeado): remove também a rede ${PROJECT}_default.
  if [[ ${#DC[@]} -gt 0 ]]; then "${DC[@]}" down -v --remove-orphans >/dev/null 2>&1 || true; fi
  docker rm -f -v "$PG_CONTAINER" "$RESTORE_CONTAINER" >/dev/null 2>&1 || true
  rm -rf "$T"
}
trap cleanup EXIT

ok()   { PASS=$((PASS+1)); printf '  ok   %s\n' "$1"; }
nok()  { FAILED=$((FAILED+1)); printf '  FAIL %s\n' "$1"; }
check() { # check "descrição" comando...
  local d="$1"; shift
  if "$@" >/dev/null 2>&1; then ok "$d"; else nok "$d"; fi
}
contains() { grep -qF -- "$2" <<<"$1"; }

# --- rclone: binário local ou wrapper em container (mesmo caminho dentro e fora) ---
export RCLONE_CONFIG_BKPTEST_TYPE=local
REMOTE="bkptest:$T/remote"
if command -v rclone >/dev/null 2>&1; then
  RCLONE="$(command -v rclone)"
else
  cat > "$T/rclone-docker" <<WRAP
#!/usr/bin/env bash
exec docker run --rm -i -u "$(id -u):$(id -g)" -v "$T:$T" -e RCLONE_CONFIG_BKPTEST_TYPE "$RCLONE_IMAGE" "\$@"
WRAP
  chmod +x "$T/rclone-docker"
  RCLONE="$T/rclone-docker"
fi
printf '#!/usr/bin/env bash\necho "rclone simulado: falha de rede" >&2\nexit 1\n' > "$T/rclone-fail"
chmod +x "$T/rclone-fail"

# --- Postgres descartável com o serviço `postgres` que o pg-backup.sh espera ---
cat > "$T/compose.yml" <<YML
services:
  postgres:
    image: $PG_IMAGE
    container_name: $PG_CONTAINER
    environment:
      POSTGRES_USER: nps_user
      POSTGRES_PASSWORD: bkp-test-only
      POSTGRES_DB: nps_db
    tmpfs:
      - /var/lib/postgresql/data
YML
export COMPOSE_PROJECT_NAME="$PROJECT"
DC=(docker compose -f "$T/compose.yml")
"${DC[@]}" up -d >/dev/null 2>&1 || { echo "falha ao subir o postgres de teste"; exit 2; }
ready=0
for _ in $(seq 1 60); do
  if docker exec "$PG_CONTAINER" psql -h 127.0.0.1 -U nps_user -d nps_db -tAc 'SELECT 1' >/dev/null 2>&1; then ready=1; break; fi
  sleep 1
done
(( ready )) || { echo "postgres de teste não ficou pronto"; exit 2; }
psql_in() { docker exec -i "$PG_CONTAINER" psql -U nps_user -v ON_ERROR_STOP=1 -q "$@"; }
psql_in -d nps_db -c 'CREATE DATABASE weather_db' &&
psql_in -d nps_db -c 'CREATE TABLE "NpsResponse"(id serial PRIMARY KEY, score int NOT NULL, "createdAt" timestamp NOT NULL DEFAULT now());
  INSERT INTO "NpsResponse"(score) SELECT g % 11 FROM generate_series(1,40) g;' &&
psql_in -d weather_db -c 'CREATE TABLE weather_data(id serial PRIMARY KEY, city text NOT NULL, timestamp timestamptz NOT NULL);
  INSERT INTO weather_data(city, timestamp) SELECT '"'"'Recife'"'"', now() - g * interval '"'"'1 hour'"'"' FROM generate_series(1,25) g;' \
  || { echo "seed falhou"; exit 2; }

# Execuções
BKENV=(env COMPOSE_FILE="$T/compose.yml" BACKUP_DIR="$T/bkdir" RCLONE_BIN="$RCLONE" BACKUP_REMOTE_BASE="$REMOTE" TMPDIR="$T/tmp")
backup() { "${BKENV[@]}" "$@" bash "$BK/pg-backup.sh" 2>&1; }
restore() { env FORCE=1 TMPDIR="$T/tmp" RCLONE_BIN="$RCLONE" CONTAINER_NAME="$RESTORE_CONTAINER" "$@" 2>&1; }
no_run_dirs() { [[ -z "$(ls -A "$T/bkdir" | grep '^run\.')" ]]; }
remote_empty() { [[ -z "$(ls -A "$T/remote")" ]]; }
no_restore_container() { [[ -z "$(docker ps -a --filter "name=$RESTORE_CONTAINER" -q)" ]]; }
no_restore_tmp() { [[ -z "$(ls -A "$T/tmp")" ]]; }

WEEKDAY=2026-12-08   # terça
SUNDAY=2026-12-06    # domingo, ISO 2026-W49

echo "== pg-backup.sh"
echo "-- caminho feliz (dia útil): dumps em daily/ com a data"
out="$(backup BACKUP_DATE=$WEEKDAY)"; rc=$?
check "sai com 0" test "$rc" -eq 0
for f in nps_db.dump weather_db.dump manifest.txt; do
  check "daily/$WEEKDAY/$f no remoto e não vazio" test -s "$T/remote/daily/$WEEKDAY/$f"
done
check "sem weekly/ em dia útil" test ! -e "$T/remote/weekly"
check "manifesto com contagens reais" test "$(cat "$T/remote/daily/$WEEKDAY/manifest.txt")" = $'nps_db NpsResponse 40\nweather_db weather_data 25'
check "dump é legível pelo pg_restore -l" bash -c "docker exec -i $PG_CONTAINER pg_restore -l < '$T/remote/daily/$WEEKDAY/nps_db.dump'"
check "temporários run.* removidos" no_run_dirs

echo "-- domingo: cópia semanal além da diária"
out="$(backup BACKUP_DATE=$SUNDAY)"; rc=$?
check "sai com 0" test "$rc" -eq 0
check "daily/$SUNDAY/weather_db.dump" test -s "$T/remote/daily/$SUNDAY/weather_db.dump"
check "weekly/2026-W49/nps_db.dump" test -s "$T/remote/weekly/2026-W49/nps_db.dump"
check "weekly/2026-W49/manifest.txt" test -s "$T/remote/weekly/2026-W49/manifest.txt"

echo "-- falha de pg_dump (usuário inexistente)"
rm -rf "$T/remote"; mkdir "$T/remote"
out="$(backup BACKUP_DATE=$WEEKDAY PG_USER=usuario_inexistente)"; rc=$?
check "sai com código != 0" test "$rc" -ne 0
check "mensagem cita pg_dump e o banco" contains "$out" "pg_dump falhou em nps_db"
check "nada enviado ao remoto" remote_empty
check "temporários run.* removidos" no_run_dirs

echo "-- falha de upload (rclone falha)"
out="$(backup BACKUP_DATE=$WEEKDAY RCLONE_BIN="$T/rclone-fail")"; rc=$?
check "sai com código != 0" test "$rc" -ne 0
check "mensagem cita upload e o arquivo" contains "$out" "upload de nps_db.dump para daily/$WEEKDAY falhou"
check "nada enviado ao remoto" remote_empty
check "temporários run.* removidos (dumps não ficam em disco)" no_run_dirs

echo "-- rclone ausente"
out="$(backup BACKUP_DATE=$WEEKDAY RCLONE_BIN="$T/nao-existe")"; rc=$?
check "sai com código != 0" test "$rc" -ne 0
check "mensagem cita rclone" contains "$out" "rclone não encontrado"

echo "-- variáveis BACKUP_* ausentes (sem BACKUP_REMOTE_BASE)"
out="$(env -u BACKUP_REMOTE_BASE -u BACKUP_BUCKET COMPOSE_FILE="$T/compose.yml" BACKUP_DIR="$T/bkdir" bash "$BK/pg-backup.sh" 2>&1)"; rc=$?
check "sai com código != 0" test "$rc" -ne 0
check "mensagem cita BACKUP_BUCKET" contains "$out" "BACKUP_BUCKET"

echo "== test-restore.sh"
rm -rf "$T/remote"; mkdir "$T/remote"
backup BACKUP_DATE=2026-12-07 >/dev/null
backup BACKUP_DATE=$WEEKDAY >/dev/null
GOOD="$T/remote/daily/$WEEKDAY"

echo "-- restauração íntegra via --dir"
out="$(restore bash "$BK/test-restore.sh" --dir "$GOOD")"; rc=$?
check "sai com 0" test "$rc" -eq 0
check "reporta contagem de nps_db" contains "$out" "nps_db.NpsResponse: restauradas=40 manifesto=40"
check "reporta contagem de weather_db" contains "$out" "weather_db.weather_data: restauradas=25 manifesto=25"
check "reporta a última leitura" bash -c "grep -Eq 'ultima=20[0-9]{2}-' <<<\"\$1\"" _ "$out"
check "mensagem final de sucesso" contains "$out" "OK: os dois bancos restauraram"
check "sem container residual" no_restore_container
check "sem arquivo temporário residual" no_restore_tmp

echo "-- restauração íntegra via rclone (escolhe o daily/ mais recente)"
out="$(restore env BACKUP_REMOTE_BASE="$REMOTE" bash "$BK/test-restore.sh")"; rc=$?
check "sai com 0" test "$rc" -eq 0
check "escolheu daily/$WEEKDAY" contains "$out" "dump mais recente: daily/$WEEKDAY"
check "sem container residual" no_restore_container
check "sem arquivo temporário residual" no_restore_tmp

echo "-- dump corrompido (truncado)"
BAD="$T/bad"; mkdir "$BAD"; cp "$GOOD"/* "$BAD"/
size=$(stat -c %s "$BAD/weather_db.dump"); head -c $((size / 2)) "$GOOD/weather_db.dump" > "$BAD/weather_db.dump"
out="$(restore bash "$BK/test-restore.sh" --dir "$BAD")"; rc=$?
check "sai com código != 0" test "$rc" -ne 0
check "indica o banco e a etapa (weather_db/pg_restore)" contains "$out" "FALHA [weather_db/pg_restore]"
check "sem container residual" no_restore_container
check "sem arquivo temporário residual" no_restore_tmp

echo "-- arquivo que nem é dump"
printf 'lixo' > "$BAD/nps_db.dump"
out="$(restore bash "$BK/test-restore.sh" --dir "$BAD")"; rc=$?
check "sai com código != 0" test "$rc" -ne 0
check "indica nps_db/pg_restore" contains "$out" "FALHA [nps_db/pg_restore]"
check "sem container residual" no_restore_container

echo "-- manifesto acima do restaurado (fora da tolerância)"
BAD2="$T/bad2"; mkdir "$BAD2"; cp "$GOOD"/* "$BAD2"/
printf 'nps_db NpsResponse 400\nweather_db weather_data 25\n' > "$BAD2/manifest.txt"
out="$(restore bash "$BK/test-restore.sh" --dir "$BAD2")"; rc=$?
check "sai com código != 0" test "$rc" -ne 0
check "indica nps_db/contagem" contains "$out" "FALHA [nps_db/contagem]"
check "sem container residual" no_restore_container

echo "-- arquivo ausente na pasta"
rm "$BAD2/manifest.txt"
out="$(restore bash "$BK/test-restore.sh" --dir "$BAD2")"; rc=$?
check "sai com código != 0" test "$rc" -ne 0
check "indica arquivos" contains "$out" "FALHA [arquivos]"
check "sem arquivo temporário residual" no_restore_tmp

echo "-- remoto sem backups"
mkdir "$T/vazio"
out="$(restore env BACKUP_REMOTE_BASE="bkptest:$T/vazio" bash "$BK/test-restore.sh")"; rc=$?
check "sai com código != 0" test "$rc" -ne 0
check "indica download" contains "$out" "FALHA [download]"

echo
echo "resultado: $PASS ok, $FAILED falhas"
(( FAILED == 0 ))
