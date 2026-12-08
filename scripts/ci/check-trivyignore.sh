#!/usr/bin/env bash
# Valida o .trivyignore: toda entrada (linha que não é comentário nem vazia) precisa
# ser precedida por um comentário "# motivo: ... | revisar até: AAAA-MM-DD" com data não vencida.
#
# Uso: scripts/ci/check-trivyignore.sh [arquivo]   (padrão: .trivyignore)
# TODAY=AAAA-MM-DD sobrescreve a data de hoje (testes).
set -euo pipefail

file="${1:-.trivyignore}"
today="${TODAY:-$(date -u +%F)}"
[[ -f "$file" ]] || { echo "check-trivyignore: arquivo não encontrado: $file" >&2; exit 2; }

re='^#[[:space:]]*motivo:[[:space:]]*[^|[:space:]][^|]*\|[[:space:]]*revisar até:[[:space:]]*([0-9]{4}-[0-9]{2}-[0-9]{2})[[:space:]]*$'
fail=0
reason=""   # último comentário de justificativa válido ainda não consumido
n=0

while IFS= read -r line || [[ -n "$line" ]]; do
  n=$((n + 1))
  line="${line%$'\r'}"
  if [[ -z "${line//[[:space:]]/}" ]]; then
    reason=""                      # linha em branco separa o comentário da entrada
  elif [[ "$line" =~ ^[[:space:]]*# ]]; then
    if [[ "$line" =~ $re ]]; then reason="${BASH_REMATCH[1]}"; fi
  else
    entry="${line%%#*}"; entry="${entry//[[:space:]]/}"
    if [[ -z "$reason" ]]; then
      echo "$file:$n: '$entry' sem '# motivo: ... | revisar até: AAAA-MM-DD' na linha anterior" >&2
      fail=1
    elif ! date -u -d "$reason" +%F >/dev/null 2>&1 || [[ "$(date -u -d "$reason" +%F)" != "$reason" ]]; then
      echo "$file:$n: '$entry' com data de revisão inválida: $reason" >&2
      fail=1
    elif [[ "$reason" < "$today" ]]; then
      echo "$file:$n: '$entry' com revisão vencida em $reason (hoje: $today); reavalie" >&2
      fail=1
    fi
    reason=""                      # cada entrada exige o seu próprio comentário
  fi
done < "$file"

[[ $fail -eq 0 ]] && echo "check-trivyignore: OK ($file)"
exit "$fail"
