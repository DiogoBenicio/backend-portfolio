#!/bin/sh
# Valida os post-mortems de docs/postmortems/ (spec engineering-docs).
#
# Para cada PM-*.md exige:
#   - as 9 seções do TEMPLATE.md (heading "## <nome>" exato);
#   - ao menos uma ação na tabela de "## Ações", cada uma com ID, dono e
#     status `feito` ou `aberto`; ação `feito` precisa citar evidência;
#   - uma linha no índice README.md com link para o arquivo e a coluna
#     "Ações abertas" igual à quantidade de ações `aberto` do documento.
#
# Uso: scripts/docs/check-postmortems.sh [diretório]   (padrão: docs/postmortems)
set -u

dir=${1:-"$(cd "$(dirname "$0")/../.." && pwd)/docs/postmortems"}
index="$dir/README.md"
errors=0

fail() {
  printf 'ERRO: %s\n' "$*" >&2
  errors=$((errors + 1))
}

if [ ! -d "$dir" ]; then
  fail "diretório $dir não existe"
  exit 1
fi
if [ ! -f "$index" ]; then
  fail "índice $index não existe"
  exit 1
fi

sections='Resumo
Impacto
Linha do tempo
Causa raiz
Detecção
O que funcionou
O que não funcionou
Ações
Lições'

found=0
for file in "$dir"/PM-*.md; do
  [ -f "$file" ] || continue
  found=$((found + 1))
  name=$(basename "$file")

  # 1. Seções obrigatórias
  old_ifs=$IFS
  IFS='
'
  for section in $sections; do
    if ! grep -qxF "## $section" "$file"; then
      fail "$name: seção \"## $section\" ausente"
    fi
  done
  IFS=$old_ifs

  # 2. Tabela de ações: linhas "|" entre "## Ações" e o próximo "## ",
  #    sem o cabeçalho (1ª linha) e o separador (2ª linha).
  actions=$(awk '
    /^## / { in_sec = ($0 == "## Ações"); next }
    in_sec && /^\|/ { n++; if (n > 2) print }
  ' "$file")

  if [ -z "$actions" ]; then
    fail "$name: tabela de ações vazia ou ausente em \"## Ações\""
    open=0
  else
    problems=$(printf '%s\n' "$actions" | awk -F'|' '
      function trim(s) { gsub(/^[ \t]+|[ \t]+$/, "", s); return s }
      {
        id = trim($2); dono = trim($4); status = trim($5); ev = trim($6)
        gsub(/`/, "", status)
        label = (id == "" ? "linha " NR : id)
        if (id == "") print "ação sem ID (" label ")"
        if (dono == "" || dono == "-" || dono == "—") print "ação " label " sem dono"
        if (status != "feito" && status != "aberto")
          print "ação " label " com status \"" status "\" (use feito ou aberto)"
        if (status == "feito" && (ev == "" || ev == "-" || ev == "—"))
          print "ação " label " marcada feito sem evidência"
      }')
    if [ -n "$problems" ]; then
      printf '%s\n' "$problems" | while IFS= read -r p; do
        printf 'ERRO: %s: %s\n' "$name" "$p" >&2
      done
      errors=$((errors + $(printf '%s\n' "$problems" | wc -l)))
    fi
    open=$(printf '%s\n' "$actions" | awk -F'|' '
      { s = $5; gsub(/[ \t`]/, "", s); if (s == "aberto") n++ }
      END { print n + 0 }')
  fi

  # 3. Presença no índice e contagem de ações abertas
  row=$(grep -F "](./$name)" "$index" | grep '^|' | head -n 1)
  if [ -z "$row" ]; then
    fail "$name: não aparece no índice README.md (esperado link \"](./$name)\")"
  else
    listed=$(printf '%s\n' "$row" | awk -F'|' '{ s = $6; gsub(/[ \t]/, "", s); print s }')
    if [ "$listed" != "$open" ]; then
      fail "$name: índice informa $listed ação(ões) aberta(s), o documento tem $open"
    fi
  fi
done

if [ "$found" -eq 0 ]; then
  fail "nenhum PM-*.md em $dir"
fi

if [ "$errors" -gt 0 ]; then
  printf '%d problema(s) nos post-mortems.\n' "$errors" >&2
  exit 1
fi
printf 'OK: %d post-mortem(s) válidos em %s\n' "$found" "$dir"
