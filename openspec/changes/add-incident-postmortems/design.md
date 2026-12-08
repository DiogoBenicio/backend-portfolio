## Context

Não existe pasta `docs/`. Os fatos dos dois incidentes estão em commits e nas changes arquivadas de 2026-12-04 (`move-openweather-key-to-backend`, `redact-openweather-key-in-logs`). Em produção desde 2026-05-21 (v1.0.0); a v1.2.0 (2026-12-05) levou as correções. Convenção do repositório: texto em pt-BR, commits convencionais, specs com cenários verificáveis. Motivação: ver proposal.md.

## Goals / Non-Goals

**Goals:** registro honesto e verificável de cada incidente; formato único; ações com dono e status que não apodrecem; validação mecânica no CI.
**Non-Goals:** inventar métricas que o histórico não tem; atribuir culpa a pessoas.

## Decisions

**D1 — Formato blameless com seções fixas.**
Contexto: sem estrutura fixa o post-mortem vira narrativa e perde as ações. Alternativas: texto livre; ADR (registra decisão, não incidente). Escolha: `TEMPLATE.md` com Resumo, Impacto, Linha do tempo (data/hora com fuso, fato, commit), Causa raiz (técnica e de processo), Detecção, O que funcionou, O que não funcionou, Ações (tabela com ID, ação, dono, status `feito` ou `aberto`, evidência) e Lições. Linguagem sobre sistemas e decisões, nunca sobre pessoas. Consequências: o script (D4) consegue validar.

**D2 — Fatos reconstruídos só do que o repositório prova; lacunas ficam explícitas.**
Contexto: não há logs de produção nem métricas de usuários afetados no repositório. Escolha: onde o dado não existe (ex.: quantas vezes o 500 foi servido, se a chave foi usada por terceiros), o post-mortem diz "não medido" e registra isso como lição/ação, em vez de estimar. Cada afirmação da linha do tempo cita commit ou change. Consequência: texto menos dramático e totalmente auditável.

**D3 — Conteúdo reconstruído dos dois incidentes.**
- PM-001 (gateway 500 em vez de 429). Causa: `@fastify/rate-limit` lança o objeto do `errorResponseBuilder` com `status` e sem `statusCode`; o error handler do `server.ts` só lia `statusCode` e respondia 500. Agravante: o commit `78e1d85` (2026-05-29, auditoria de 25 bugs) passou a trocar a mensagem de qualquer 5xx por "Erro interno do servidor", apagando "Muitas requisições" e `retryAfter`, que o frontend usava como sinal (`isGatewayRateLimit` ainda aceita o 500 legado). Efeito: o modal de bloqueio nunca disparava; o visitante via erro genérico. Correção: `b6d1a99` (2026-12-04 15:49 -0300) extrai `middleware/errorHandler.ts`, lê `status` e preserva o contrato 429, com `errorHandler.test.ts` (limite de cota, limite global e esconder detalhe de 5xx). Detecção: ao implementar o limite de 60/min (`41be6ee`), no mesmo dia. Prevenção: teste que monta o gateway como o `server.ts` (rate limit real + handler real); spec `rate-limiting` ("Contrato da resposta 429"). Janela de exposição a confirmar com `git log -S` e as tags (v1.0.x a v1.1.1).
- PM-002 (chave exposta). Causa: `NEXT_PUBLIC_OPENWEATHER_API_KEY` entrou no bundle estático; a variável existe desde `eec62ce` (2026-03-20) e o frontend static export servido pelo nginx está em produção desde 2026-05-21. Qualquer visitante lia a chave no JavaScript ou nas URLs `appid=`. Risco: cota esgotada por terceiros (429 derruba clima e gap-fill) e abuso atribuído à conta. Correções em 2026-12-04: `10f0228` (frontend usa `/api/weather/{geocode,geocode/reverse,current/by-coords}`), `2bb1196` (nginx serve tiles em `/tiles/owm/*` com a chave só no servidor, remove o build arg, tira a OpenWeather do `connect-src`), `41be6ee` e `8ded6b1` (limite de 60/min e 429 do provedor não bloqueia visitante). Segunda onda: `0d2976d` (change `redact-openweather-key-in-logs`): o WebClient colocava a URI com `appid=` nas mensagens de exceção e a chave ia para os logs da weather-api; correção com `%replace` no Logback e logs só com status e tipo. Prevenção: guard no `nginx/Dockerfile` que falha o build se `appid=<32 hex>` aparecer em `out/` (hoje também no CI). Ação pendente: rotacionar a chave (a antiga foi exposta); o status é confirmado pelo dono antes de fechar o texto.

**D4 — Validação por script no CI (`check-postmortems.sh`).**
Alternativas: só revisão humana; lint de markdown. Escolha: script POSIX que, para cada `docs/postmortems/PM-*.md`, exige as seções do template, exige linha na tabela de ações com dono e status preenchidos, e exige que o arquivo apareça no índice. Roda no CI (job leve, sem dependência). Consequências: sem custo de VM; um post-mortem fora do padrão deixa o run vermelho.

**D5 — Prazo e gatilho no processo.**
Escolha: todo incidente de produção corrigido gera post-mortem em até 7 dias corridos da correção publicada; incidente é qualquer comportamento errado visível a visitantes ou exposição de segredo, não bug achado antes do deploy. O item entra no checklist da skill `release-versioning`. A regra é verificável pelo reviewer na revisão da change de correção, não por automação (impossível detectar incidente por script).

**D6 — Capability `engineering-docs` compartilhada.**
É o lar de regras sobre documentação que precisa ficar verdadeira. A change `improve-readme-presentation` adiciona nela requisitos de README; aqui os nomes são distintos e tudo é ADDED, portanto a ordem de arquivamento é livre; o primeiro a arquivar cria a capability e o segundo apenas acrescenta.

## Risks / Trade-offs

- [Narrativa reconstruída errar um fato] → cada item cita commit/change e as tarefas incluem conferir com `git show`; lacunas marcadas "não medido".
- [Post-mortem virar burocracia em projeto de uma pessoa] → template curto e prazo de 7 dias; só incidentes de produção.
- [Expor detalhe sensível] → nenhum valor de chave, IP ou credencial no texto; só nomes de variáveis.
- [Script frágil a mudanças de formato] → seções comparadas por heading exato e documentadas no template.

## Migration Plan

Criar a pasta e os dois documentos, depois o script e o passo de CI. Rollback: remover os arquivos; nada em runtime é afetado.
