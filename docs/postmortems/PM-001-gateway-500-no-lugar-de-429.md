# PM-001: gateway devolvia 500 no lugar de 429 quando o rate limit estourava

> Blameless: este documento descreve sistemas e decisões, não pessoas. Cada fato cita um commit, uma tag ou uma change; o que o repositório não prova está marcado como "não medido" ou "não registrado".

- **Status:** revisado pelo agente; revisão do operador pendente (tarefa 6.1 da change `add-incident-postmortems`)
- **Serviços afetados:** gateway-api (origem), frontend (efeito visível)
- **Correção publicada em:** 2026-12-04 15:49 -0300 (`b6d1a99`), na tag `v1.2.0` de 2026-12-05
- **Post-mortem escrito em:** 2026-12-08

## Resumo

Quando um visitante passava do limite de requisições, o gateway respondia HTTP 500 em vez de 429. Até a v1.0.2, a mensagem "Muitas requisições" ainda seguia no corpo do 500 e o frontend a usava como sinal para abrir o modal de bloqueio. A partir da v1.1.0 (2026-05-29), o gateway passou a trocar a mensagem de todo 5xx por "Erro interno do servidor", e o modal deixou de disparar: o visitante via um erro genérico. A correção `b6d1a99` (2026-12-04) faz o error handler ler o campo certo e devolver o contrato 429.

## Impacto

- **Visível para visitantes:** quem excedia o limite via erro genérico em vez do modal de bloqueio com contagem regressiva, e o bloqueio de 1 hora do frontend não era aplicado.
- **Janela de exposição:**
  - 500 com a mensagem preservada (modal ainda funcionava graças ao contorno no frontend): da `v1.0.0` (2026-05-21, primeiro deploy em produção) até a `v1.0.2`.
  - 500 com a mensagem mascarada (modal quebrado): da `v1.1.0` (2026-05-29, primeira tag que contém `78e1d85`) até a `v1.2.0` (2026-12-05, primeira tag que contém `b6d1a99`). Cerca de seis meses.
  - Data e hora exatas do deploy de cada tag na VM: não registrado.
- **Volume afetado:** não medido. O repositório não guarda logs de produção nem contagem de respostas por status; não há como saber quantos visitantes passaram pelo limite nessa janela.
- **Efeito colateral:** cada estouro de limite entrava no log do gateway como `logger.error("Erro interno: ...")`, porque o handler tratava o status como 5xx (`server.ts` da `v1.1.0`). Quantidade: não medido.

## Linha do tempo

| Data/hora | Fato | Evidência |
|---|---|---|
| 2026-03-20 13:20 -0300 | O gateway registra o `@fastify/rate-limit` com `errorResponseBuilder` devolvendo `{ status: 429, message: "Muitas requisições..." }`; o error handler calcula `error.statusCode ?? 500`. O objeto lançado pelo plugin tem `status` e não tem `statusCode`, então a resposta sai como 500 com a mensagem original. | `d60d9d9` (`gateway-api/src/server.ts`) |
| 2026-03-28 00:21 -0300 | O frontend passa a aceitar "500 com a mensagem 'Muitas requisições'" como rate limit, com o comentário "Gateway pode retornar 500 com mensagem de rate limit antes do fix ser deployado". O sintoma é contornado no cliente; o gateway não muda. | `3c24e41` (`frontend/src/lib/api/weatherClient.ts`, `npsClient.ts`) |
| 2026-05-21 13:09 -0300 | Primeira versão em produção, já com o 500 e com o contorno do frontend. | tag `v1.0.0` |
| 2026-05-29 00:58 -0300 | Auditoria de bugs (item M3): o handler passa a devolver "Erro interno do servidor" em todo status >= 500, para não vazar `err.message`. A mudança é correta para erros reais, mas apaga a mensagem que o frontend usava como sinal. | `78e1d85` (`gateway-api/src/server.ts`) |
| 2026-05-29 12:09 -0300 | O mascaramento chega a uma release: o modal de bloqueio deixa de disparar em produção. | tag `v1.1.0` |
| 2026-12-04 15:44 -0300 | A spec baseline `rate-limiting` registra o requisito "Contrato da resposta 429" (`status: 429`, `message`, `retryAfter`, `retryAfterMs` e cabeçalhos). | `ca6f54f` (`openspec/specs/rate-limiting/spec.md`) |
| 2026-12-04 15:49 -0300 | Limite de 60/min por IP nas rotas da cota da OpenWeather, com teste que espera 429 na 61ª chamada. | `41be6ee` (`gateway-api/src/__tests__/quotaRateLimit.test.ts`) |
| 2026-12-04 15:49 -0300 | Correção: o handler vai para `middleware/errorHandler.ts`, lê `status` além de `statusCode` e preserva o contrato 429; `errorHandler.test.ts` cobre limite de cota, limite global e o mascaramento de 5xx. | `b6d1a99` |
| 2026-12-04 16:05 -0300 | O frontend passa a bloquear só em 429 do gateway (corpo com `retryAfterMs`); o 500 legado continua aceito em `isGatewayRateLimit`. | `8ded6b1` (`frontend/src/lib/errors.ts`) |
| 2026-12-05 00:11 -0300 | Release com a correção. | tag `v1.2.0` |

## Causa raiz

- **Técnica:** o `@fastify/rate-limit` lança o próprio objeto devolvido pelo `errorResponseBuilder`. Esse objeto tinha `status: 429` e nenhum `statusCode`, e o error handler global só lia `statusCode`, caindo no padrão 500. Desde `78e1d85`, o mesmo handler substitui a mensagem de qualquer 5xx, o que removeu o único sinal ("Muitas requisições") de que aquele 500 era, na verdade, um limite excedido.
- **De processo:**
  - O sintoma apareceu em desenvolvimento em março e foi compensado no cliente (`3c24e41`) em vez de corrigido na origem. Dois serviços passaram a depender de um formato acidental (500 + texto da mensagem) que nenhum teste ou spec descrevia.
  - Não havia teste que montasse o gateway como em produção (rate limit real + error handler real); os testes do handler e do plugin eram independentes, e a mudança de `78e1d85` passou sem quebrar nenhum deles.
  - Não havia contrato escrito da resposta 429 até a spec baseline de 2026-12-04.

## Detecção

Durante a implementação do limite de 60/min (`41be6ee`), segundo o design da change `add-incident-postmortems` (D3). O git confirma a proximidade: os dois commits têm o mesmo horário (2026-12-04 15:49:36 -0300) e o teste do `41be6ee` espera 429 na 61ª chamada. Isso foi cerca de seis meses depois do mascaramento chegar à produção. Não há alerta, log analisado nem relato de visitante registrado.

## O que funcionou

- A auditoria de `78e1d85` estava certa em esconder `err.message` de erros 5xx; a correção manteve esse comportamento e o cobriu com teste ("esconde o detalhe de erros 5xx").
- O commit `b6d1a99` explica a causa na mensagem, o que tornou este post-mortem reconstruível só pelo git.
- A correção extraiu o handler para um módulo testável (`middleware/errorHandler.ts`) em vez de remendar o `server.ts`.
- O frontend manteve a compatibilidade com o 500 legado, então a ordem de deploy entre gateway e frontend não importava.

## O que não funcionou

- Contornar no cliente um erro do servidor escondeu o bug por meses e criou um acoplamento invisível.
- Nenhum teste de integração exercitava o caminho "limite estourado → resposta HTTP".
- Sem métrica de respostas por status no gateway, um aumento de 500 não seria notado nem com o problema em produção.

## Ações

| ID | Ação | Dono | Status | Evidência |
|---|---|---|---|---|
| A1 | Teste que monta o gateway com o rate limit e o error handler reais (cota, global e 5xx mascarado) | mantenedor | feito | `b6d1a99` (`gateway-api/src/__tests__/errorHandler.test.ts`) |
| A2 | Contrato da resposta 429 descrito na spec `rate-limiting` | mantenedor | feito | `ca6f54f` (`openspec/specs/rate-limiting/spec.md`, requisito "Contrato da resposta 429") |
| A3 | Frontend bloqueia só no 429 do gateway, identificado por `retryAfterMs` | mantenedor | feito | `8ded6b1` (`frontend/src/lib/errors.ts`) |
| A4 | Cobrir o 429 em teste de contrato se a change `add-integration-contract-tests` for aplicada (o design atual dela deixa o 429 fora dos pacts) | mantenedor | aberto | |
| A5 | Medir respostas 429 e 5xx do gateway por rota, para que um próximo incidente tenha impacto mensurável | mantenedor | aberto | |

## Lições

- Contorno no cliente para erro do servidor é dívida com prazo: se for inevitável, vem acompanhado de uma ação aberta para corrigir a origem.
- Mudança em handler global de erros precisa de teste que passe pelos plugins reais, não só pelo handler isolado.
- Sem métrica, "quantos foram afetados" fica sem resposta; vale registrar isso como ação, não como estimativa.
