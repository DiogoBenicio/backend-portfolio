#!/usr/bin/env bash
# Testes do run.sh: recusas de alvo remoto não podem enviar requisição (DRY_RUN=1 não executa k6;
# e uma recusa sai antes de qualquer comando). Uso: bash loadtest/test-run.sh
set -u
RUN="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/run.sh"
fail=0

expect_refused() {
  local desc="$1"; shift
  local out rc
  out="$(DRY_RUN=1 bash "$RUN" "$@" 2>&1)"; rc=$?
  if [ "$rc" -ne 2 ] || [[ "$out" != recusado:* ]] || [[ "$out" == *"k6"* && "$out" != recusado:* ]]; then
    echo "FALHOU ($desc): rc=$rc out=$out"; fail=1
  else echo "ok: $desc"; fi
}

expect_refused "load com alvo remoto" load --target https://exemplo.com
expect_refused "rate-limit com alvo remoto" rate-limit --target https://exemplo.com --i-know-this-is-production
expect_refused "all com alvo remoto" all --target https://exemplo.com --i-know-this-is-production
expect_refused "smoke remoto sem a flag" smoke --target https://exemplo.com
expect_refused "flag sem alvo" smoke --i-know-this-is-production
expect_refused "alvo http (sem TLS)" smoke --target http://exemplo.com --i-know-this-is-production
expect_refused "cenário desconhecido" stress

out="$(DRY_RUN=1 bash "$RUN" smoke --target https://exemplo.com --i-know-this-is-production 2>&1)"; rc=$?
if [ "$rc" -eq 0 ] && [[ "$out" == *"REMOTE=1"* && "$out" == *"BASE_URL=https://exemplo.com"* ]]; then
  echo "ok: smoke remoto com flag"; else echo "FALHOU (smoke remoto com flag): rc=$rc out=$out"; fail=1; fi

out="$(DRY_RUN=1 RATE_LIMIT_WAIT=0 bash "$RUN" all 2>&1)"; rc=$?
if [ "$rc" -eq 0 ] && [ "$(grep -c 'k6 run' <<<"$out")" -eq 3 ]; then
  echo "ok: all local monta 3 execuções"; else echo "FALHOU (all local): rc=$rc out=$out"; fail=1; fi

exit "$fail"
