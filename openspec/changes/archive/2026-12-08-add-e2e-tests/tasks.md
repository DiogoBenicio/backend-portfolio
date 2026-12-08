## 1. Configuração do provedor (agente: backend)

- [x] 1.1 Escrever o teste de aceite (red) de `OpenWeatherProperties`/`OpenWeatherClientAdapter` para `OPENWEATHER_BASE_URL` (ausente usa o padrão; customizada deriva o geocoding da origem; chave vazia ainda falha o startup); verificar com `mvn -Dtest=OpenWeather* test` falhando
- [x] 1.2 Trocar `openweather.base-url` em `application.yml` por `${OPENWEATHER_BASE_URL:https://api.openweathermap.org/data/2.5}` mantendo o padrão da classe; verificar com o teste 1.1 verde e `mvn verify` da weather-api (rodar via container maven, ver notas do ambiente local)

## 2. Pacote e2e e stack de teste (agente: deploy)

- [x] 2.1 Criar `e2e/package.json`, `package-lock.json`, `playwright.config.ts` (Chromium, `workers: 1`, `retries` 1 no CI, trace, vídeo e screenshot em falha, projetos `full` e `smoke`) e entradas no `.gitignore`; verificar com `cd e2e && npm ci && npx playwright test --list`
- [x] 2.2 Criar `docker-compose.e2e.yml` com o serviço `wiremock` (imagem fixada, sem porta publicada, só em `portfolio-network`) e `OPENWEATHER_BASE_URL`/`OPENWEATHER_API_KEY=ci-fake-key` no `weather-api`; verificar com `docker compose -f docker-compose.yml -f docker-compose.e2e.yml config`
- [x] 2.3 Criar `e2e/wiremock/mappings` para `/geo/1.0/direct` (Recife), `/geo/1.0/reverse`, `/data/2.5/weather` e `/data/2.5/forecast` com valores fixos; verificar com `curl` aos endpoints do stub e depois `curl localhost/api/weather/geocode?q=Recife` pelo Nginx retornando a cidade simulada
- [x] 2.4 Documentar o uso local em `e2e/README.md` curto (subir a stack, `E2E_BASE_URL`, nota de que `localhost:80` pode não chegar ao Nginx no WSL); verificar executando os passos do README do zero

## 3. Testes E2E, red antes do job (agente: test-engineer)

- [x] 3.1 Antes de escrever o smoke, abrir `/dashboard/weather` com a rede observada e registrar quais chamadas a página faz ao carregar (inclusive se dispara `GET /current`); verificar com a lista registrada no PR e a decisão da questão em aberto
- [x] 3.2 Criar as fixtures: bloqueio de origens externas, guarda de método de escrita (só para `@smoke`) e helper de espera por resposta de rede; verificar com um teste que prova o bloqueio de um `POST` e de uma origem externa
- [x] 3.3 Teste "buscar cidade e ver clima atual" (`waitForResponse` do geocode, escolher a sugestão, conferir os valores do stub); verificar com `npx playwright test -g "clima atual"` contra a stack local
- [x] 3.4 Teste "enviar avaliação NPS e vê-la na lista e no resumo" (nome único, total antes e depois); verificar com `npx playwright test -g "NPS"`; confirmar a ordenação da lista (mais nova primeiro e limite de 20)
- [x] 3.5 Teste "erro de API não derruba o painel" com `page.route` devolvendo 500 em `/api/weather/current`; verificar com `npx playwright test -g "erro de API"` e confirmar que ele falha se o `QueryError` for removido (mutação manual)
- [x] 3.6 Suíte `@smoke` somente leitura (landing, `/dashboard/nps`, `/dashboard/ecosystem`, autocomplete); verificar com `E2E_BASE_URL=http://localhost npx playwright test --grep @smoke` na stack local e com a prova de que um `POST` injetado derruba o teste
- [x] 3.7 Adicionar `data-testid` pontuais no frontend só onde papel ou placeholder não bastarem (agente: frontend); verificar com `npm run lint` e `npm test` do frontend sem erro

## 4. Pipeline (agente: deploy)

- [x] 4.1 Adicionar o job `e2e` ao `.github/workflows/ci.yml` (gera `.env` descartável, `docker compose -f ... up -d --build --wait`, cache dos browsers, `playwright install --with-deps chromium`, execução, `timeout-minutes: 25`); verificar com `actionlint` e um PR de teste verde (job e2e verde no push da main (run 48163319681))
- [ ] 4.2 Publicar artefatos em falha (`if: failure()`: `e2e/test-results`, `e2e/playwright-report`, `docker compose logs`) e fazer `docker compose down -v` só no runner (`if: always()`); verificar quebrando um teste de propósito no PR e baixando o trace — **implementado; a verificação no GitHub Actions fica para o primeiro push**
- [x] 4.3 Incluir `e2e` no `needs` do job `deploy`; verificar com `actionlint` e lendo a ordem no gráfico do run
- [x] 4.4 Acrescentar ao job `deploy`, depois do passo "Smoke test", `actions/checkout`, `setup-node`, `npm ci` em `e2e/`, `playwright install --with-deps chromium` e `npx playwright test --grep @smoke` com `E2E_BASE_URL=https://${{ vars.PROD_DOMAIN }}`, sob a mesma condição `steps.check.outputs.enabled == 'true'`; verificar com `actionlint` e simulando as variáveis ausentes (passo pulado)
- [x] 4.5 Atualizar `README.md` com a seção de testes E2E e o diagrama do pipeline; verificar com `grep -n "E2E" README.md`

## 5. Condicional à change add-admin-auth (agente: test-engineer)

- [x] 5.1 Somente depois de `add-admin-auth` estar mergeada: fluxo admin (login em `/admin`, remover a avaliação criada no teste 3.4, `DELETE` anônimo responde 401) rodando só na stack do CI com credencial descartável em env; nunca no smoke de produção; verificar com `npx playwright test -g "admin"` e o job `e2e` verde
- [x] 5.2 Se 5.1 for adotada, acrescentar `ADMIN_USERNAME`, `ADMIN_PASSWORD_HASH` e `JWT_SECRET` descartáveis ao `docker-compose.e2e.yml` (hash com `$$`); verificar com `docker compose ... config`

## 6. Revisão (agentes: reviewer, operador)

- [x] 6.1 Revisar o diff com `bmad-review-adversarial-general` e `bmad-tea-test-review` (flakiness, esperas fixas, seletores frágeis); verificar com o relatório sem achados altos e `openspec validate --all --strict` verde — revisado pelo `reviewer` em 2026-12-08: 0 achados altos; smoke documentado como detecção pós-deploy
- [ ] 6.2 (operador) No primeiro push na `main` com tudo ativo, conferir o smoke `@smoke` no run de deploy e nos logs do Nginx de produção que nenhum `POST` partiu dele; verificar com `ssh portfolio-oci` e `sudo docker logs portfolio-nginx | grep POST` sem requisições da suíte

## Notas da aplicação

- 3.1 (rede observada ao carregar, contra a stack local): `/dashboard/weather` dispara `GET /current`, `/forecast`, `/sensors`, `/calendar` (e `/geocode` ao digitar); `/dashboard/ecosystem` dispara `GET /current` (São Paulo, no `LiveMetrics`), `/metrics`, `/health`, `/weather/health` e `/nps/summary`; `/dashboard/map` dispara `GET /windfield`; `/dashboard/nps` dispara `/nps/summary` e `/nps/responses`. `GET /current` e `GET /sensors` gravam no banco (`save`), então o smoke os aborta no browser (somente leitura também nos dados) e usa `/dashboard/map` para o autocomplete. Decisão da questão em aberto: o upsert do `GET /current` fica fora do smoke.
- 4.1 e 4.2 estão implementados e passam no `actionlint`, mas ficam abertas: a verificação pede um PR de teste verde e um teste quebrado de propósito com o trace baixado (operador, no GitHub). 4.3 e 4.4 verificadas com `actionlint`; o passo do smoke herda `steps.check.outputs.enabled == 'true'`.
- 6.1 feita pelo `reviewer` em 2026-12-08.
- Local (WSL): `localhost:80` do host não chega ao Nginx; a suíte rodou em container Playwright com `--network container:portfolio-nginx` (documentado em `e2e/README.md`).

## Pendências no arquivamento (2026-12-08)

As tarefas ainda abertas acima dependem do dono ou de um run real do GitHub Actions e foram consolidadas em [`docs/runbooks/pendencias-operador.md`](../../../../docs/runbooks/pendencias-operador.md).
