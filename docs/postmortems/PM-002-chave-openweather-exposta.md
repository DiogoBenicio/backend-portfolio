# PM-002: chave da OpenWeather exposta no browser e nos logs da weather-api

> Blameless: este documento descreve sistemas e decisões, não pessoas. Cada fato cita um commit, uma tag ou uma change; o que o repositório não prova está marcado como "não medido" ou "não registrado". Nenhum valor de chave aparece aqui, só nomes de variáveis.

- **Status:** revisado pelo agente; revisão do operador pendente (tarefa 6.1 da change `add-incident-postmortems`)
- **Serviços afetados:** frontend e nginx (chave no bundle e nas requisições do browser), weather-api (chave nos logs)
- **Correção publicada em:** 2026-12-04 (`10f0228`, `2bb1196`, `0d2976d`), na tag `v1.2.0` de 2026-12-05
- **Post-mortem escrito em:** 2026-12-08

## Resumo

A chave da API da OpenWeather entrava no bundle estático do frontend como `NEXT_PUBLIC_OPENWEATHER_API_KEY` e o browser a enviava em URLs com `appid=` (tiles do mapa, geocoding e clima por coordenadas). Qualquer visitante podia lê-la no JavaScript servido ou na aba de rede, da `v1.0.0` (2026-05-21) até a `v1.2.0` (2026-12-05). A correção, em 2026-12-04, moveu todas as chamadas para o servidor (weather-api e nginx) e adicionou um guard de build. Uma segunda onda, no mesmo dia, impediu que a chave fosse gravada nos logs da weather-api. A rotação da chave exposta ainda não está registrada.

## Impacto

- **Exposição:** a chave ficou legível por qualquer visitante do site em produção, no bundle JavaScript e nas URLs das requisições do browser.
- **Janela de exposição no browser:** da `v1.0.0` (2026-05-21, primeiro deploy em produção, com a chave como build arg do `nginx/Dockerfile`) até a `v1.2.0` (2026-12-05, primeira tag sem ela). Cerca de seis meses e meio. Data e hora exatas dos deploys na VM: não registrado.
- **Janela de exposição nos logs:** desde quando a weather-api gravava a mensagem das exceções do WebClient (com a URI e o `appid=`): não registrado. Fim: `0d2976d`, na `v1.2.0`. O log não é público, mas fica na VM, no `docker logs` e em diagnósticos copiados.
- **Uso por terceiros:** não medido. O repositório não tem acesso ao painel de uso da conta da OpenWeather; não há como saber se a chave foi usada fora do portfólio.
- **Risco potencial (descrito na change `move-openweather-key-to-backend`):** terceiros consumirem a cota compartilhada (cerca de 60 chamadas/min no plano gratuito), o que derruba clima, previsão e gap-fill do portfólio com 429, e abuso atribuído à conta do dono.

## Linha do tempo

| Data/hora | Fato | Evidência |
|---|---|---|
| 2026-03-20 16:41 -0300 | O mapa ganha camadas e geocoding feitos pelo browser, com a chave em `NEXT_PUBLIC_OPENWEATHER_API_KEY`. | `eec62ce` (`frontend/src/components/map/WeatherMap.tsx`, `frontend/.env.local.example`) |
| 2026-05-20 16:18 -0300 | O frontend passa a ser um static export servido pelo nginx; a chave entra no `next build` como build arg (`docker-compose.yml` → `nginx/Dockerfile`). | `33e7a3d`; `nginx/Dockerfile` e `docker-compose.yml` da `v1.0.0` |
| 2026-05-21 13:09 -0300 | Primeira versão em produção, com a chave no bundle. | tag `v1.0.0` |
| 2026-12-04 15:44 -0300 | Change `move-openweather-key-to-backend` planejada. | `2bfa90c` |
| 2026-12-04 15:44 -0300 | O frontend deixa de chamar a OpenWeather: busca, geocoding reverso e clima por coordenadas passam por `/api/weather/{geocode,geocode/reverse,current/by-coords}`. | `10f0228` |
| 2026-12-04 15:49 -0300 | Limite de 60/min por IP no gateway para as rotas que consomem a cota. | `41be6ee` |
| 2026-12-04 15:52 -0300 | A weather-api expõe geocoding e clima por coordenadas. | `cf31e76` |
| 2026-12-04 15:52 -0300 | O nginx serve os tiles em `/tiles/owm/*` com a chave só no servidor; o build arg sai do compose e dos Dockerfiles; a OpenWeather sai do `connect-src` da CSP; o `nginx/Dockerfile` falha o build se `out/` contiver `appid=` seguido de 32 hex. | `2bb1196` |
| 2026-12-04 15:56 -0300 | Change `redact-openweather-key-in-logs` planejada: o WebClient põe a URI com `appid=` nas mensagens de exceção, e a weather-api as gravava no log. | `f13ab51` |
| 2026-12-04 16:05 -0300 | O 429 repassado pelo provedor deixa de bloquear o visitante por 1 h; só o 429 do gateway bloqueia. | `8ded6b1` |
| 2026-12-04 16:13 -0300 | Segunda onda: `%replace` de `appid=` no padrão do Logback (`application.yml`) e logs só com status e tipo da exceção no `GlobalExceptionHandler`, no adapter e no gap-fill. | `0d2976d` |
| 2026-12-04 16:11 a 16:13 -0300 | As duas changes são arquivadas. | `2dc5481`, `b8cd426`; `openspec/changes/archive/2026-12-04-*` |
| 2026-12-05 00:11 -0300 | Release com as correções. | tag `v1.2.0` |
| Não registrado | Rotação da chave na OpenWeather e no `.env` da VM. | listada como follow-up do usuário em `openspec/changes/archive/2026-12-04-move-openweather-key-to-backend/tasks.md` |

## Causa raiz

- **Técnica:** o Next.js embute no JavaScript do cliente toda variável `NEXT_PUBLIC_*` disponível no `next build`. Com o static export, não havia servidor do frontend para guardar a chave; as chamadas à OpenWeather eram feitas pelo browser e levavam a chave na query (`appid=`), único modo de autenticação da API. Na weather-api, as exceções do Spring WebClient incluem a URI completa na mensagem, e os handlers gravavam `ex.getMessage()`.
- **De processo:**
  - O prefixo `NEXT_PUBLIC_` foi tratado como configuração, não como publicação; nenhuma verificação de build procurava segredos no bundle.
  - A migração para static export (`33e7a3d`) manteve o build arg sem reavaliar o que ia para o cliente.
  - Até 2026-12-04 não havia specs versionadas com requisito de "nenhum segredo no bundle" ou "nenhuma credencial em log": o OpenSpec foi adotado em `ca6f54f`, no mesmo dia da correção, e esses requisitos entraram pelas duas changes arquivadas.

## Detecção

O gatilho exato não está registrado. O primeiro registro é o planejamento da change `move-openweather-key-to-backend` (`2bfa90c`, 2026-12-04 15:44 -0300), cerca de seis meses e meio depois da chave chegar à produção; a proposta descreve o problema a partir do próprio código (variável `NEXT_PUBLIC_*` e chamadas do browser). A exposição nos logs foi registrada 12 minutos depois, na mesma linha de trabalho (`f13ab51`). Não há alerta nem aviso externo registrado.

## O que funcionou

- A correção não removeu funções: busca, clique no mapa, popup e as quatro camadas continuaram, agora pelo próprio domínio.
- Defesa em camadas: guard de build, chave só no servidor, cache e limite por IP, mascaramento no Logback e correção das fontes do log.
- A segunda onda tratou um caminho que a primeira não cobria (logs), em vez de dar o problema por encerrado.
- O plano de migração deixou a rotação por último, para permitir rollback do nginx sem quebrar o mapa.

## O que não funcionou

- A exposição durou mais de seis meses em produção sem nenhuma verificação automática.
- A rotação da chave depende de ação manual fora do repositório e não tem registro de conclusão.
- Não há como saber se houve uso por terceiros: o uso da conta do provedor não é acompanhado.

## Ações

| ID | Ação | Dono | Status | Evidência |
|---|---|---|---|---|
| A1 | Chamadas de geocoding e clima por coordenadas pela weather-api, sem chave no browser | mantenedor | feito | `10f0228`, `cf31e76` |
| A2 | Tiles servidos pelo nginx em `/tiles/owm/*`, build arg removido e OpenWeather fora do `connect-src` | mantenedor | feito | `2bb1196` |
| A3 | Guard de build contra `appid=` no `nginx/Dockerfile` (roda também no job `docker-build` do CI) | mantenedor | feito | `2bb1196` (`nginx/Dockerfile`) |
| A4 | Mascaramento `%replace` de `appid=` no Logback e logs sem `ex.getMessage()` do WebClient | mantenedor | feito | `0d2976d` (`weather-api/src/main/resources/application.yml`) |
| A5 | Limite de 60/min por IP nas rotas que consomem a cota | mantenedor | feito | `41be6ee` |
| A6 | Rotacionar a chave na OpenWeather, atualizar `OPENWEATHER_API_KEY` no `.env` da VM, reconstruir weather-api e nginx e revogar a chave antiga | operador | aberto | |
| A7 | Acompanhar o uso da conta da OpenWeather para que um vazamento futuro tenha impacto mensurável | operador | aberto | |

## Lições

- Em front-end estático, toda variável lida no build é pública; segredo só existe no servidor.
- Verificação automática (guard de build) vale mais que cuidado manual, porque continua valendo depois que o contexto é esquecido.
- Corrigir a exposição principal não basta: logs, mensagens de erro e diagnósticos copiados também carregam segredos.
- Um segredo exposto só está resolvido quando é rotacionado; até lá, a ação fica aberta e visível no índice.
