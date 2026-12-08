## Why

Os testes de hoje são unitários e de integração por serviço (Jest, Vitest, `mvn verify`). Nada prova que o caminho completo funciona: browser → Nginx → gateway → API → banco. Uma quebra de contrato entre o frontend e o gateway, uma rota errada no Nginx ou um erro de CSP passam pelo CI e só aparecem em produção. O smoke do deploy só confere `/`, `/api/health` e `/api/weather/health`, sem exercitar a interface.

## What Changes

- Pacote `e2e/` com `package.json` próprio e Playwright (Chromium), fora dos workspaces dos serviços. Fluxos: buscar cidade e ver o clima atual; enviar avaliação NPS e vê-la na lista e no resumo; falha de API num bloco do painel sem derrubar a página.
- Job `e2e` no workflow `CI`: sobe a stack com `docker compose` no runner, com um **WireMock em container só no CI** no lugar da OpenWeather, roda a suíte e publica trace, vídeo e screenshots como artefatos quando falha. O job entra no `needs` do deploy.
- Suíte `@smoke` somente leitura contra a produção, executada pelo job de deploy depois do smoke HTTP atual; ela bloqueia qualquer requisição de escrita.
- weather-api: `openweather.base-url` passa a poder vir de `OPENWEATHER_BASE_URL` (hoje a URL é fixa no `application.yml`); sem a variável, nada muda.
- `docker-compose.e2e.yml` (somente CI e uso local) com o WireMock e a variável apontando para ele. Nenhum container novo em produção.
- Tarefa condicional: fluxo admin, só depois da change `add-admin-auth`.

## Capabilities

### New Capabilities
- `end-to-end-testing`: suíte E2E, simulação do provedor no CI, artefatos de falha e smoke de produção somente leitura.

### Modified Capabilities
- `weather-current-forecast`: URL base da OpenWeather configurável por ambiente.

## Impact

- Novos: `e2e/` (config, specs, fixtures, mapeamentos do WireMock), `docker-compose.e2e.yml`.
- Alterados: `.github/workflows/ci.yml` (job `e2e`, `needs` do deploy, passo de smoke Playwright), `weather-api/src/main/resources/application.yml`, `.gitignore` (`e2e/node_modules`, `e2e/test-results`, `e2e/playwright-report`), possivelmente `data-testid` pontuais no frontend, `README.md`.
- Produção: nenhuma mudança de container nem de memória; o WireMock não existe fora do CI. A variável nova não é definida na VM, então a URL do provedor continua a de hoje.
- Custo: Actions gratuito para repositório público; o job leva alguns minutos a mais por run (build da stack mais Playwright).
- Depende de: `add-ci-cd-pipeline` (cria `ci.yml` e o job de deploy que esta change estende; o PR dela precisa estar mergeado antes). Relação opcional com `add-admin-auth` (fluxo admin).
