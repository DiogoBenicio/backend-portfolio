#!/usr/bin/env bash
# Verifica a paridade estrutural entre o README em português e o em inglês.
#
# Uso: scripts/docs/check-readme-parity.sh [README.md] [README.en.md]
#
# Compara (não compara texto, só estrutura):
#   1. número de headings por nível;
#   2. número de linhas de tabela em cada seção, na ordem;
#   3. conjunto de URLs e imagens (exceto o link de troca de idioma e âncoras #);
#   4. conjunto de versões do changelog (### vX.Y.Z);
# e confere que todo caminho local citado (links e imagens, inclusive o GIF)
# existe a partir da raiz do repositório (REPO_ROOT, padrão: raiz deste script).
# Blocos de código cercados por ``` são ignorados.
set -euo pipefail

pt="${1:-README.md}"
en="${2:-README.en.md}"
root="${REPO_ROOT:-$(cd "$(dirname "$0")/../.." && pwd)}"
fail=0

for f in "$pt" "$en"; do
  [ -f "$f" ] || { echo "erro: $f não encontrado" >&2; exit 2; }
done

# Remove blocos de código cercados.
prose() { awk '/^[[:space:]]*```/ { fence = !fence; next } !fence' "$1"; }

headings() { prose "$1" | grep -oE '^#{1,6} ' | sort | uniq -c | awk '{ printf "h%d: %d\n", length($2), $1 }'; }

# Uma linha por seção: "<n>. <heading> -> <linhas de tabela>"; só o número entra na comparação.
table_rows() {
  prose "$1" | awk '
    /^#{1,6} / { if (n) print n, rows; n++; rows = 0; next }
    /^[[:space:]]*\|/ { rows++ }
    END { print n, rows }'
}

# Alvos de links/imagens markdown e URLs soltas, sem o link de idioma e sem âncoras locais.
targets() {
  prose "$1" |
    grep -oE '\]\([^)[:space:]]+\)|https?://[^[:space:])|>`]+' |
    sed -E 's/^\]\((.*)\)$/\1/' |
    grep -vE '^#|^(\./)?README(\.en)?\.md$' |
    sort -u
}

versions() { prose "$1" | grep -oE '^### v[0-9]+\.[0-9]+\.[0-9]+' | sort -u; }

compare() {
  local label="$1" a="$2" b="$3"
  if ! diff_out="$(diff <(printf '%s\n' "$a") <(printf '%s\n' "$b"))"; then
    echo "FALHA [$label]: $pt (<) e $en (>) divergem:"
    printf '%s\n' "$diff_out" | grep -E '^[<>]' | sed 's/^/  /'
    fail=1
  else
    echo "ok    [$label]"
  fi
}

compare "headings por nível" "$(headings "$pt")" "$(headings "$en")"
compare "linhas de tabela por seção (nº da seção, linhas)" "$(table_rows "$pt")" "$(table_rows "$en")"
compare "URLs e imagens" "$(targets "$pt")" "$(targets "$en")"
compare "versões do changelog" "$(versions "$pt")" "$(versions "$en")"

# Caminhos locais citados precisam existir.
missing=()
while IFS= read -r t; do
  case "$t" in http://* | https://* | mailto:* | "") continue ;; esac
  path="${t%%#*}"
  path="${path#./}"
  [ -e "$root/$path" ] || missing+=("$path")
done < <(targets "$pt"; targets "$en")
if [ "${#missing[@]}" -gt 0 ]; then
  echo "FALHA [arquivos citados]: não existem em $root:"
  printf '%s\n' "${missing[@]}" | sort -u | sed 's/^/  /'
  fail=1
else
  echo "ok    [arquivos citados]"
fi

# Link de troca de idioma: o português aponta para o inglês e vice-versa.
check_lang_link() {
  if ! grep -qE "\]\((\./)?$(basename "$2" | sed 's/\./\\./g')\)" "$1"; then
    echo "FALHA [link de idioma]: $1 não tem link para $(basename "$2")"
    fail=1
  else
    echo "ok    [link de idioma em $1]"
  fi
}
check_lang_link "$pt" "$en"
check_lang_link "$en" "$pt"

if [ "$fail" -ne 0 ]; then
  echo "READMEs fora de paridade: atualize $en junto com $pt." >&2
  exit 1
fi
echo "READMEs em paridade."
