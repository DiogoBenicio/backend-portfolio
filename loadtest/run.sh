#!/usr/bin/env bash
# Testes de carga k6 do portfólio.
#
#   loadtest/run.sh smoke|load|rate-limit|all            # stack local (override de carga já no ar)
#   loadtest/run.sh smoke --target https://<domínio> --i-know-this-is-production
#
# Alvo remoto: SOMENTE `smoke` (1 req/s por 30 s) e SOMENTE com --target e --i-know-this-is-production.
# `load`, `rate-limit` e `all` recusam alvo remoto sem enviar nenhuma requisição.
# Variáveis: DRY_RUN=1 (só imprime o comando k6), RATE_LIMIT_WAIT (padrão 70 s antes do rate-limit),
# K6_EXTRA_ENV (ex.: "-e P95_MS=1" para forçar um threshold a falhar).
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
K6_IMAGE="grafana/k6:1.4.0"   # manter igual ao docker-compose.loadtest.yml
COMPOSE=(docker compose -f "$ROOT/docker-compose.yml" -f "$ROOT/loadtest/docker-compose.loadtest.yml" --profile loadtest)

die() { echo "recusado: $*" >&2; exit 2; }

scenario="${1:-}"
[ -n "$scenario" ] || die "uso: run.sh smoke|load|rate-limit|all [--target URL --i-know-this-is-production]"
shift

target=""
confirmed=0
while [ $# -gt 0 ]; do
  case "$1" in
    --target) [ $# -ge 2 ] || die "--target exige uma URL"; target="$2"; shift 2 ;;
    --i-know-this-is-production) confirmed=1; shift ;;
    *) die "argumento desconhecido: $1" ;;
  esac
done

case "$scenario" in smoke|load|rate-limit|all) ;; *) die "cenário desconhecido: $scenario" ;; esac

if [ -n "$target" ]; then
  [ "$scenario" = "smoke" ] || die "alvo remoto só aceita o cenário smoke"
  [ "$confirmed" = "1" ] || die "alvo remoto exige --i-know-this-is-production"
  case "$target" in https://*) ;; *) die "alvo remoto deve ser https://" ;; esac
elif [ "$confirmed" = "1" ]; then
  die "--i-know-this-is-production sem --target"
fi

mkdir -p "$ROOT/loadtest/results"
export LOADTEST_UID="$(id -u)"

run_k6() {
  local name="$1"; shift
  local summary="/results/${name}-summary.json"
  if [ -n "$target" ]; then
    local cmd=(docker run --rm --user "$LOADTEST_UID" -v "$ROOT/loadtest:/scripts:ro" -v "$ROOT/loadtest/results:/results"
      "$K6_IMAGE" run --quiet -e "BASE_URL=$target" -e REMOTE=1 --summary-export "$summary" "/scripts/${name}.js")
  else
    # shellcheck disable=SC2206
    local cmd=("${COMPOSE[@]}" run --rm --no-deps k6 run --quiet ${K6_EXTRA_ENV:-} --summary-export "$summary" "/scripts/${name}.js")
  fi
  if [ "${DRY_RUN:-0}" = "1" ]; then echo "${cmd[*]}"; return 0; fi
  "${cmd[@]}"
}

run_rate_limit() {
  local wait_s="${RATE_LIMIT_WAIT:-70}"
  echo ">> aguardando ${wait_s}s para a janela de rate limit do IP ficar limpa"
  [ "${DRY_RUN:-0}" = "1" ] || sleep "$wait_s"
  run_k6 rate-limit
}

case "$scenario" in
  smoke|load) run_k6 "$scenario" ;;
  rate-limit) run_rate_limit ;;
  all) run_k6 smoke; run_k6 load; run_rate_limit ;;
esac
