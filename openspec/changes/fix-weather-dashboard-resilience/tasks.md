# Tasks

## 1. weather-api: testes de aceite primeiro (agente: test-engineer)
- [x] 1.1 Escrever teste red (JUnit) para o gap-fill idempotente: persistir slots do `/sensors` e reexecutar sobre os mesmos ids SHALL NÃO lançar erro nem duplicar (cenário "Gap-fill reexecutado sobre slots já existentes" de `weather-history`), e verificar com `mvn -q test` que falha
- [x] 1.2 Escrever teste red no `GlobalExceptionHandler`/controller para resposta vazia/inválida do provedor → **502** (cenário de `weather-current-forecast`), e para timeout de provedor → 504, e verificar que falham
- [x] 1.3 Escrever teste red para o fail-fast da `OPENWEATHER_API_KEY` ausente/vazia no startup e para a segurança de concorrência do cache do `GetWindFieldService` (uma só busca com cache frio sob chamadas simultâneas), e verificar que falham

## 2. weather-api: implementação (agente: backend)
- [x] 2.1 Adicionar upsert nativo `INSERT ... ON CONFLICT (id) DO NOTHING` no `WeatherJpaRepository` (`@Modifying @Query(nativeQuery=true)`) e fazer `PostgresWeatherAdapter.save` delegar a ele (remover o check-then-save + catch), e verificar com o teste de 1.1 verde
- [x] 2.2 Adicionar `.timeout(Duration.ofSeconds(8))` ao `Mono` antes do `.block()` nos adapters OpenWeather e Open-Meteo, e verificar que um provedor lento resulta em 504
- [x] 2.3 Mapear `IllegalStateException` (resposta vazia/inválida) para HTTP 502 no `GlobalExceptionHandler` com mensagem pt-BR no contrato `{ status, error, message }`, e verificar com o teste de 1.2 verde
- [x] 2.4 Validar `OPENWEATHER_API_KEY` no startup (fail-fast via `@PostConstruct`/`@Validated` nas properties de config), e verificar com o teste de 1.3
- [x] 2.5 Tornar o cache do `GetWindFieldService` seguro para concorrência (`synchronized`/`AtomicReference` com dupla verificação), e verificar com o teste de 1.3 verde
- [x] 2.6 Rodar `mvn test` e reconstruir com `docker compose up --build -d weather-api`, e verificar `docker compose ps` healthy e `curl` ao `/api/weather/sensors` retornando 200 (não 500) ao reexecutar sobre dados existentes

## 3. gateway-api e nginx: alinhamento de timeouts (agente: deploy)
- [x] 3.1 Revisar/confirmar os timeouts da cadeia (gateway `ProxyService` 15 s; nginx `/api` `proxy_read_timeout` 30 s) para que cada camada externa espere mais que a interna, ajustando se necessário em `nginx.dev.conf` e `nginx.prod.conf`, e verificar com `nginx -t` no container
- [x] 3.2 Reconstruir `docker compose up --build -d gateway-api nginx` (quando tocados) e verificar `docker compose ps` healthy

## 4. frontend: testes de aceite primeiro (agente: test-engineer)
- [x] 4.1 Escrever teste red (Vitest) garantindo que o `QueryClient` tem `throwOnError: false` e que um erro de query NÃO é relançado, e verificar que falha
- [x] 4.2 Escrever teste red para a UI do painel de clima exibindo estado de erro (com "tentar novamente") quando a query falha, em vez de propagar exceção, e verificar que falha

## 5. frontend: implementação (agente: frontend)
- [x] 5.1 Trocar `throwOnError` para `false` no `QueryClient` (`src/app/providers.tsx`) e verificar com o teste de 4.1 verde
- [x] 5.2 Criar `src/app/error.tsx` (Error Boundary de rota do App Router) com UI amigável em pt-BR e `reset()`, e `src/app/dashboard/error.tsx` se necessário, e verificar que uma exceção de renderização cai no boundary
- [x] 5.3 Tratar `isError`/`isLoading` nos blocos do painel de clima (`src/app/dashboard/weather/page.tsx`) com mensagem pt-BR e "tentar novamente" (`refetch`), corrigindo o estado silenciosamente vazio quando `errorCurrent` é `RateLimitError`, e verificar com o teste de 4.2 verde
- [x] 5.4 Garantir `throwOnError: false`/estado de erro também nos hooks e telas de map e nps (`/dashboard/map`, `/dashboard/nps`), e verificar que falha de uma query não quebra a página
- [x] 5.5 Usar timeout axios maior (30 s) só para as chamadas pesadas `/sensors` e `/history` (config por-requisição em `src/lib/api/weatherClient.ts`), mantendo 10 s nas leves, e verificar com teste/curl
- [x] 5.6 Rodar `npx prettier --write "src/**/*.{ts,tsx}" && npx next lint && npm test` em `frontend/` e reconstruir `docker compose up --build -d nginx` (static export embutido), e verificar `docker compose ps` healthy

## 6. Verificação integrada (agentes: runner + reviewer)
- [ ] 6.1 Em `make dev` (ou stack local), abrir `/dashboard/weather`, `/dashboard/map` e `/dashboard/nps`, simular falha/timeout de uma API e verificar que aparece estado de erro tratado em pt-BR, sem a tela "Application error"
- [x] 6.2 Reexecutar `/api/weather/sensors` sobre um intervalo já populado (após restart do weather-api) e verificar 200 com a série completa, sem 500 de `weather_data_pkey` nos logs
- [x] 6.3 Revisar o diff com o agente `reviewer` (skills `weather-api-patterns`, `frontend-ui`, `gateway-patterns`, `infra-ops`, `bmad-review-edge-case-hunter`) e verificar que não restam achados `high`

## 7. Correções da revisão (agentes: backend + frontend)
- [x] 7.1 weather-api: aplicar `.timeout()` por cidade em `fetchWindFieldData` (cidade que estoura é descartada) e reduzir o timeout das chamadas externas de 8 s para 6 s (design D4/D5), com teste que prova o corte no campo de vento
- [x] 7.2 weather-api: criar `ProviderResponseException` lançada pelos adapters para resposta vazia/inválida e mapear só ela para 502 (`IllegalStateException` genérica volta ao 500), logando com stack trace, com testes dos dois caminhos
- [x] 7.3 weather-api: testes determinísticos em H2 de race (duas transações no mesmo slot, a primeira segura o commit) e de rollback-only (duas gravações do mesmo slot numa transação externa), que falhariam no código antigo, mais um caso com campos nulos (`description`, `icon`, `wind_direction`) e `Instant` lido de volta; adicionar `@Transactional` defensivo no `insertIfAbsent` e corrigir a contagem/log de pontos salvos do gap-fill
- [x] 7.4 frontend: exibir erro só quando não há dado (`error && !data`) nos blocos de clima e NPS, criar `src/app/global-error.tsx` e mostrar `QueryError` com retry na lista de respostas do NPS, com testes
- [x] 7.5 Rodar `mvn test`, `npx prettier --write "src/**/*.{ts,tsx}" && npx next lint && npm test`, e verificar que passam (exceto os testes red da change `redact-openweather-key-in-logs`, que não são desta change)

## Workflow follow-up
- Arquivar a change com `/openspec-archive-change fix-weather-dashboard-resilience` após a implementação e a revisão estarem completas.
