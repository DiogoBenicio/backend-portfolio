#!/usr/bin/env bash
# Mapeia arquivos alterados (um por linha, no stdin) para serviços do docker compose.
#
# Saída (stdout, uma linha):
#   ALL                          → reconstruir a stack inteira (compose ou postgres mudou)
#   weather-api gateway-api ...  → só esses serviços, na ordem de dependência
#   (vazio)                      → nada a reconstruir (docs, openspec, infra, .github...)
#
# Uso:
#   git diff --name-only OLD NEW | scripts/ci/changed-services.sh
set -euo pipefail

declare -A hit=()
all=false

while IFS= read -r file; do
  [[ -z "$file" ]] && continue
  case "$file" in
    docker-compose.yml | postgres/*) all=true ;;
    weather-api/*) hit[weather-api]=1 ;;
    nps-api/*) hit[nps-api]=1 ;;
    gateway-api/*) hit[gateway-api]=1 ;;
    frontend/* | nginx/*) hit[nginx]=1 ;;
    *) ;; # README, docs/, openspec/, infra/, .github/, scripts/ → sem rebuild
  esac
done

if $all; then
  echo "ALL"
  exit 0
fi

out=()
# Ordem de dependência do compose: APIs → gateway → nginx
for svc in weather-api nps-api gateway-api nginx; do
  [[ -n "${hit[$svc]:-}" ]] && out+=("$svc")
done
echo "${out[*]:-}"
