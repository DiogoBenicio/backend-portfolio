## Why

O README afirma que o sistema roda numa VM de 1 GB, mas não há número que mostre quanto ele aguenta, nem prova automatizada de que o rate limit do gateway funciona sob carga. Sem isso, uma regressão de desempenho (ou um limite quebrado) passa despercebida, e o portfólio não tem evidência de capacidade para mostrar.

## What Changes

- Scripts k6 em `loadtest/`: `smoke` (a stack responde), `load` (leitura de clima de cidade em cache e NPS summary, com thresholds) e `rate-limit` (comprova 429 após 500/min globais e 60/min nas rotas de cota da OpenWeather).
- Override `loadtest/docker-compose.loadtest.yml` que, sobre o `docker-compose.yml`, aponta a weather-api para um stub WireMock no lugar da OpenWeather e adiciona o serviço `k6` (profile `loadtest`); os serviços de produção mantêm os mesmos `mem_limit`.
- Script `loadtest/run.sh` para rodar local (`smoke|load|rate-limit`); contra produção, só `smoke`, com taxa baixa e flag explícita.
- Job `load-test` no `ci.yml`, só em `workflow_dispatch`: sobe a stack com o stub no runner, roda k6 com thresholds e publica o resumo como artefato.
- `docs/performance.md` com resultados (data, versão, hardware) e números-chave no README.

Fora de escopo: teste de carga contra a produção, testes de stress até derrubar, medição de desempenho do frontend no navegador (Lighthouse), mudança dos limites do gateway, autoscaling.

Serviços afetados: nenhum em código (nginx, frontend, gateway-api, nps-api, weather-api e postgres inalterados); só arquivos novos de teste, compose de teste e CI.

## Capabilities

### New Capabilities
- `performance-testing`: como o desempenho e o rate limit são medidos e quais limiares o pipeline impõe; separada de `infrastructure` porque tem ciclo próprio (thresholds, ambiente, resultados publicados).

### Modified Capabilities

## Impact

- Novos: `loadtest/` (scripts k6, stub WireMock, override do compose, `run.sh`), `docs/performance.md`.
- Alterados: `.github/workflows/ci.yml` (job `load-test`), `README.md`.
- Dependência: `add-ci-cd-pipeline` (cria o `ci.yml`). A change `add-supply-chain-security` também edita o `ci.yml`; os dois jobs são independentes, mas os PRs devem ser mesclados em sequência para evitar conflito.
- Relacionada: `add-e2e-tests` (tarefa 1.2 torna a URL da OpenWeather configurável por `OPENWEATHER_BASE_URL`). Quem for aplicada primeiro faz a alteração; a outra só reaproveita.
- VM de produção: nenhuma mudança; nada novo roda lá.
- Custo: US$ 0 (Actions gratuito em repositório público; cota da OpenWeather não é consumida).
