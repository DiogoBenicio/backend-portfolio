# Tasks

## 1. weather-api: testes de aceite primeiro (agente: test-engineer)

- [x] 1.1 Escrever testes red (JUnit/Mockito) para `GeocodeCityService`, `ReverseGeocodeService` e `GetCurrentWeatherByCoordsService` cobrindo os cenários das specs `weather-geocoding` e `weather-current-forecast` (validação, dedup, lista vazia, sem persistência, cache) e verificar com `mvn -q test` que falham por ausência das classes/métodos
- [x] 1.2 Escrever testes red para `TtlCache` (expiração com relógio injetado, descarte acima do limite) e casos novos em `WeatherControllerValidationTest` (`q` curto, `lat=95`, `lon=200`) e verificar que falham pelo motivo certo

## 2. weather-api: implementação (agente: backend)

- [x] 2.1 Criar `domain/model/GeoLocation` e `domain/support/TtlCache` (sem framework, `Clock` injetável) e verificar com os testes de 1.2 verdes
- [x] 2.2 Adicionar `fetchCurrentWeatherByCoords`, `geocodeDirect` e `geocodeReverse` ao port `WeatherProviderClient` e ao `OpenWeatherClientAdapter` (DTO de geocoding em `adapter/out/openweather/dto`) e verificar com teste do adapter usando servidor HTTP mockado
- [x] 2.3 Criar os três use cases (port in + service) com os caches do design D4 e sem acesso ao repositório no de coordenadas, registrar em `UseCaseConfig` e verificar com os testes de 1.1 verdes
- [x] 2.4 Expor `GET /current/by-coords`, `GET /geocode` e `GET /geocode/reverse` no `WeatherController` com validação (`@DecimalMin/@DecimalMax`, `@Size(min=2,max=100)`, padrão de cidade) e `GeoLocationResponse` no mapper, e verificar com `WeatherControllerValidationTest` verde
- [x] 2.5 Rodar `mvn test`, reconstruir com `docker compose up --build -d weather-api` e verificar com `curl` via gateway que os três endpoints respondem e que um 429 da OpenWeather vira 429 em pt-BR

> Nota (2.5): `mvn test` fecha com 113/115. As 2 falhas (`PostgresWeatherAdapterTest$SaveTests.shouldGenerateDeterministicId` e `GetWeatherSensorsServiceTest.shouldFetchAndSaveHistoricalWhenGapsExist`) já falhavam no commit `b174ae0`, antes desta change, e ficam fora do escopo.

## 3. gateway-api: limite da cota (agente: backend)

- [x] 3.1 Adicionar teste Jest que faz 61 chamadas a `/api/weather/geocode` via `fastify.inject` e espera 429 no último, com OPTIONS fora do limite, e verificar que falha
- [x] 3.2 Criar `QUOTA_RATE_LIMIT` (60/min) em `proxyRoutes.ts` para `current/by-coords`, `geocode` e `geocode/reverse`, registrado antes do catch-all, e verificar com o teste de 3.1 verde
- [x] 3.3 Rodar `npx prettier --write "src/**/*.{ts,js}" && npx eslint src && npm test` e reconstruir com `docker compose up --build -d gateway-api`, e verificar `docker compose ps` healthy

## 4. frontend: sem chamadas diretas (agente: frontend)

- [x] 4.1 Escrever testes Vitest red em `src/__tests__/weatherClient.test.ts` para `weatherApi.geocode`, `reverseGeocode` e `getCurrentByCoords` chamando `/api/weather/*` sem `appid` e verificar que falham
- [x] 4.2 Implementar os três métodos em `lib/api/weatherClient.ts` e o tipo `GeoLocation` em `types/weather.ts` e verificar com os testes de 4.1 verdes
- [x] 4.3 Trocar `useWeatherByCoords` para `weatherApi.getCurrentByCoords` (remover mapeamento OWM e `enabled: !!apiKey`) e verificar que o popup do marcador mostra clima em `make dev`
- [x] 4.4 Trocar `CitySearch` para `weatherApi.geocode` (dedup passa a ser do backend) e verificar o autocomplete em `make dev` e na aba Network (sem `openweathermap.org`)
- [x] 4.5 Em `WeatherMap`, trocar o reverso por `weatherApi.reverseGeocode`, os tiles por `/tiles/owm/<camada>/{z}/{x}/{y}.png`, remover `apiKey` de `WeatherLayers`, `MapClickHandler` e `VelocityLayer` e as condições `apiKey &&`, e verificar com `grep -rn NEXT_PUBLIC_OPENWEATHER frontend/src` vazio
- [x] 4.6 Rodar `npx prettier --write "src/**/*.{ts,tsx}" && npx next lint && npm test` em `frontend/` e verificar que passam

## 5. nginx, Docker e CSP (agente: deploy)

- [x] 5.1 Adicionar `proxy_cache_path`, `limit_req_zone`, `resolver` e as `location` de `/tiles/owm/` e `/tiles/` (design D2) em `nginx.dev.conf` e `nginx.prod.conf` e verificar com `nginx -t` no container
- [x] 5.2 Ampliar a whitelist do `envsubst` para `'${DOMAIN} ${OPENWEATHER_API_KEY}'`, falhar o entrypoint se a chave estiver vazia e passar `OPENWEATHER_API_KEY` em `environment:` do nginx no compose, e verificar que o container não sobe sem a variável
- [x] 5.3 Remover `NEXT_PUBLIC_OPENWEATHER_API_KEY` do `docker-compose.yml`, do `nginx/Dockerfile` e do `frontend/Dockerfile`, e verificar com `grep -rn NEXT_PUBLIC_OPENWEATHER` vazio no repositório
- [x] 5.4 Adicionar ao `nginx/Dockerfile`, após o `next build`, a verificação que falha o build se `out/` contiver `appid=` seguido de 32 hex, e verificar que o build passa
- [x] 5.5 Remover `https://api.openweathermap.org` e `https://tile.openweathermap.org` do `connect-src` em `security-headers.conf` e verificar no browser que não há violação de CSP no mapa
- [x] 5.6 Reconstruir com `docker compose up --build -d nginx` e verificar com `curl`: tile válido 200 PNG, camada fora da whitelist 404, `?appid=x` ignorado, segunda requisição com `X-Cache-Status: HIT` (header de debug só no dev), rajada acima do limite 429

## 6. Verificação integrada (agentes: runner + reviewer)

- [x] 6.1 Em `make dev`, percorrer busca de cidade, clique no mapa, popup do marcador e as quatro camadas, e verificar na aba Network que nenhuma requisição vai a `openweathermap.org` com `appid`
- [x] 6.2 Buscar a chave real nos arquivos servidos (`docker compose exec nginx grep -r "$OPENWEATHER_API_KEY" /var/www/frontend`) e verificar que não há ocorrência
- [x] 6.3 Revisar o diff com o agente `reviewer` (skills `security-checklist`, `weather-api-patterns`, `gateway-patterns`, `frontend-ui`, `infra-ops`) e verificar que não restam achados `high`
- [x] 6.4 Atualizar `security-checklist` e `frontend-ui` removendo a pendência da chave no bundle e verificar com `grep -rn NEXT_PUBLIC_OPENWEATHER .claude/skills` vazio

## 7. Correções da revisão (6.3, balde patch)

- [ ] 7.1 `TtlCache`: não segurar a trava durante o `loader` (single-flight por chave) e verificar com teste de concorrência (miss lento não bloqueia hit de outra chave) — agente: backend
- [ ] 7.2 Adapter: formatar lat/lon sem notação científica e verificar com teste do adapter para `lat=0.0001` — agente: backend
- [ ] 7.3 `/geocode`: aplicar o limite de 2–100 caracteres depois do `trim()` e verificar que `q="a "` dá 400 — agente: backend
- [ ] 7.4 Gateway: o limite de 60/min vale também para variações de caminho (`//`) das rotas de cota e verificar com teste Jest — agente: backend
- [x] 7.5 Frontend: `latlng.wrap()` no clique, sem retry em `RateLimitError` no `useWeatherByCoords`, `.then(ok, erro)` no reverso e `trim()` na busca, e verificar com `npm test`/lint — agente: frontend
- [x] 7.6 nginx: limitar `x`/`y` a até 6 dígitos sem zero à esquerda, `proxy_cache_valid 400 404 1m`, e guard do Dockerfile com `test -d out`, e verificar com `nginx -t` e `curl` (`/4/0005/8.png` → 404) — agente: deploy

## 8. Decisões pós-revisão (D3 revisado, D8, D9, teto global)

- [x] 8.1 Frontend: interceptor de `weatherClient`/`npsClient` só bloqueia em 429 com `retryAfterMs` (ou 500 legado com "Muitas requisições"); 429 do provedor vira erro comum, e verificar com testes Vitest para os dois casos — agente: frontend
- [ ] 8.2 weather-api: padrão Unicode para `q` do `/geocode` (D9), e verificar com `WeatherControllerGeoValidationTest` (`Łódź` → 200, `<script>` → 400) — agente: backend
- [x] 8.3 nginx: entrypoint sem chave registra aviso e tiles respondem 503 (D3 revisado), e verificar subindo a imagem sem a variável (site 200, tile 503) — agente: deploy
- [x] 8.4 nginx: teto global de tiles, `proxy_cache_lock on` e `use_stale ... updating http_429`, e verificar com `nginx -t` (dev e prod) e rajada de vários clientes — agente: deploy
- [x] 8.5 Documentar em `nginx/architecture.md` a troca do `error_log crit` nos tiles e que as camadas exigem `make dev`, e verificar que o texto cita as duas coisas — agente: deploy

## Workflow follow-up

- Deploy em produção na ordem do design (weather-api e gateway → nginx), com `git pull` em `/portfolio` antes do rebuild — só com pedido do usuário.
- **Usuário:** gerar uma chave nova na OpenWeather, atualizar `OPENWEATHER_API_KEY` no `.env` da VM, reconstruir `weather-api` e `nginx` e revogar a chave antiga.
- Arquivar com `openspec archive move-openweather-key-to-backend` para aplicar os deltas nas specs principais.
