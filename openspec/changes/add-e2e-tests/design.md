## Context

A stack tem Nginx (serve o static export e proxia `/api/`), gateway, weather-api, nps-api e Postgres. O frontend só fala `/api/*`. A weather-api exige `OPENWEATHER_API_KEY` não vazia no startup (fail-fast, spec `weather-current-forecast`) e hoje fixa a URL base: `application.yml` tem `openweather.base-url: https://api.openweathermap.org/data/2.5` e `OpenWeatherProperties` repete o padrão. O adaptador (`OpenWeatherClientAdapter`) deriva o geocoding da **origem** da mesma URL (`geoBaseUrl` troca o caminho por `/geo/1.0`), então uma única URL base cobre clima, previsão e geocoding. O Open-Meteo (`archive-api.open-meteo.com`) é constante no código, mas só serve ao `populate` de datas passadas, que nenhum fluxo desta change usa.

Investigação do ponto central: a URL base **é configurável por propriedade Spring, mas não por variável de ambiente** com nome previsível. O relaxed binding mapearia `OPENWEATHER_BASEURL`, não `OPENWEATHER_BASE_URL`, e o `application.yml` não tem placeholder. Por isso a change inclui a tarefa de torná-la configurável (`${OPENWEATHER_BASE_URL:https://api.openweathermap.org/data/2.5}`), sem mudar o padrão.

## Goals / Non-Goals

**Goals:** pegar regressões entre frontend, Nginx, gateway e APIs no PR; rodar sem segredo real e sem rede externa; provar a produção depois do deploy sem alterar dados.
**Non-Goals:** testes visuais, carga, cross-browser (só Chromium), cobrir mapa e camadas Leaflet, rollback automático em falha do smoke, tornar o Open-Meteo configurável.

## Decisions

- **Pacote `e2e/` independente.** `package.json` e lockfile próprios, `@playwright/test` fixado. Alternativa: dentro de `frontend/`. Descartada: acopla o E2E ao build do frontend, mistura dependências pesadas (browsers) no `npm ci` do frontend e não representa o sistema inteiro.
- **Stub do provedor: WireMock em container só no CI.** `docker-compose.e2e.yml` (override usado com `-f docker-compose.yml -f docker-compose.e2e.yml`) adiciona `wiremock` e define `OPENWEATHER_BASE_URL=http://wiremock:8080/data/2.5` e `OPENWEATHER_API_KEY=ci-fake-key` no `weather-api`. Mapeamentos JSON em `e2e/wiremock/mappings` para `/geo/1.0/direct`, `/geo/1.0/reverse`, `/data/2.5/weather` e `/data/2.5/forecast`, com valores fixos que os testes conferem. Alternativas: (a) chave real em secret do GitHub: gasta cota, falha em forks e depende de rede; (b) perfil Spring de teste com adaptador fake: altera o código de produção e deixa de testar o `WebClient` real; (c) mock no Playwright (`page.route`): não exercita gateway nem weather-api, que é justamente o que o E2E deve provar. Mantemos `page.route` só para injetar falhas (o 500 do cenário de resiliência).
- **Chave fictícia compatível com as guardas.** `ci-fake-key` não está vazia (passa o fail-fast) e não casa `appid=[0-9a-f]{32}`, então a varredura do build do `nginx` continua válida. O Nginx renderiza `OPENWEATHER_API_KEY` só para tiles, que a suíte não usa.
- **Isolamento de rede no browser.** Uma fixture bloqueia qualquer origem diferente da aplicação (tiles, IBGE, RainViewer, fontes), tornando os testes determinísticos; falhar por recurso externo indisponível não é regressão nossa.
- **Stack do CI.** `docker compose up -d --build --wait postgres weather-api nps-api gateway-api nginx wiremock`, sem `seed`, `seed-nps` nem certbot. Sem o seed a lista NPS começa com o que o `postgres/init` criar; o teste usa nome único e compara o total antes e depois, com `workers: 1` para não haver corrida no contador. O `.env` do CI é gerado no job com valores descartáveis.
- **Seletores.** Preferir papéis e placeholders (`getByPlaceholder("Buscar cidade...")`); o `label` do `NpsForm` não está associado ao campo, então `getByLabel` não serve. Onde faltar âncora estável, `data-testid` pontual no frontend (tarefa própria).
- **Falha injetada com `page.route`.** O teste de resiliência intercepta `/api/weather/current` com 500 e confere o `QueryError` do bloco, sem "Application error" (spec `frontend-dashboard`, "Resiliência a falhas de API").
- **Artefatos.** `trace: "retain-on-failure"`, `video: "retain-on-failure"`, `screenshot: "only-on-failure"`, reporter `html` + `list`; `actions/upload-artifact@v4` com `if: failure()` para `e2e/test-results`, `e2e/playwright-report` e `docker compose logs`. `retries: 1` no CI para tolerar a primeira consulta lenta da JVM sem esconder falha real (um teste que só passa no retry aparece como "flaky" no relatório).
- **Smoke de produção como projeto Playwright separado.** Testes etiquetados `@smoke` (`--grep @smoke`), `baseURL` vindo de `E2E_BASE_URL`. Uma fixture compartilhada faz `context.route("**/*")` e aborta, registrando erro, qualquer método diferente de `GET`/`HEAD`/`OPTIONS`; o teste falha se isso ocorrer. Conteúdo: landing carrega; `/dashboard/nps` mostra resumo e lista (leitura); `/dashboard/ecosystem` mostra os serviços; autocomplete de cidade devolve sugestões (um `GET /geocode`, sem persistência). Fica de fora o clima atual por cidade, porque `GET /current` **persiste** a leitura (upsert por cidade e hora): não é somente leitura em sentido estrito. A página de clima só é aberta para conferir ausência de "Application error"; se ela fizer `current` ao carregar, é o mesmo tráfego de qualquer visitante, e isso será conferido na tarefa 3.1 e registrado se ocorrer.
- **Onde roda o smoke.** No runner do próprio job `deploy`, depois do smoke HTTP (`curl`), com `npm ci` e `playwright install --with-deps chromium` limitados ao `e2e/`. Não roda dentro da VM (1 GB, sem Playwright). Só depende de `vars.PROD_DOMAIN`; reaproveita a condição `enabled` do job, então sem configuração de deploy também é pulado. Trade-off: falha aqui deixa o run vermelho mas o deploy já aconteceu; reverter continua manual (fora de escopo).
- **Capability nova `end-to-end-testing`, não ADDED em `infrastructure`.** Os requisitos descrevem comportamento de uma suíte e dos seus gates (cobertura de fluxos, smoke somente leitura, artefatos), não a topologia de containers e da VM. Além disso a `infrastructure` está sendo alterada pela change `add-ci-cd-pipeline` (ainda não arquivada); um delta paralelo no mesmo requisito geraria conflito no archive. O vínculo com o deploy fica descrito aqui e nas tarefas.
- **`concurrency` e `timeout`.** O job `e2e` tem `timeout-minutes: 25`, herda o `concurrency` por ref do workflow e não toca no grupo `deploy-production`.

## Risks / Trade-offs

- [Job lento: build de 4 imagens e Playwright] → roda em paralelo aos demais; cache de npm e de browsers do Playwright (`~/.cache/ms-playwright`); sem seed.
- [Primeira subida da JVM lenta] → `--wait` com health checks e `start_period` já definidos no compose; `retries: 1`.
- [Flakiness do autocomplete (debounce de 350 ms)] → esperar a resposta de rede de `/api/weather/geocode` (`waitForResponse`), nunca `waitForTimeout`.
- [Limite de 60 req/min por IP no geocoding] → a suíte faz poucas chamadas; o smoke de produção faz uma. Um 429 vira falha de teste, não bloqueio de 1 h (o frontend só bloqueia com `retryAfterMs`, e o Playwright usa contexto novo, sem `localStorage`).
- [Stub divergir da OpenWeather real] → os mapeamentos são copiados de respostas reais anonimizadas e os testes unitários do adaptador já cobrem o formato real; o smoke de produção pega a divergência de integração mais grosseira.
- [`OPENWEATHER_BASE_URL` mal configurada em produção redirecionaria a chave] → a variável só existe no override de CI; na VM não é definida.
- [Dados criados no CI] → a stack é descartada ao fim do job; nada vai a produção.

## Migration Plan

1. Tornar a URL base configurável (sem efeito sem a variável) e subir a stack E2E localmente com `docker compose -f docker-compose.yml -f docker-compose.e2e.yml`.
2. Adicionar o job `e2e` ao `ci.yml` e verificar em PR.
3. Incluí-lo no `needs` do deploy e acrescentar o passo do smoke `@smoke` após o smoke HTTP.
4. Rollback: remover o job e o passo; a variável nova é inerte sem valor.

## Open Questions

- O fluxo admin entra nesta change (tarefa condicional 5.1) ou numa seguinte, depois de `add-admin-auth` estar mergeada?
- Fixar a versão do WireMock e do Playwright por digest ou só por tag?
- Aceitar o upsert idempotente do `GET /current` no smoke (uma linha por cidade e hora) ou manter o clima fora dele?
