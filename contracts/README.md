# Contratos consumer-driven (Pact, sem broker)

Os clientes do frontend (`weatherClient`, `npsClient`) geram os pacts em `contracts/pacts/`; as APIs os verificam. Os arquivos são versionados: mudar o contrato é um diff visível no PR.

| Pact | Consumidor → provedor | Interações |
|---|---|---|
| `frontend-weather-api.json` | `weatherApi` → weather-api | 9: current, current/by-coords, geocode, geocode/reverse, forecast, history, cities, sensors, calendar |
| `frontend-nps-api.json` | `npsApi` → nps-api | 3: submit, getSummary, listResponses |

## Convenção do path público

Os pacts usam o path que o browser enxerga (`/api/weather/...`, `/api/nps/...`), não o interno (`/api/v1/...`). Cada provedor aplica a mesma reescrita do gateway (`PATH_REWRITES` em `gateway-api/src/config/routeConfig.ts`) antes de responder; o teste `gateway-api/src/__tests__/pactRouting.test.ts` lê os pacts e exige que cada path resolva, pelo `PATH_REWRITES` real, para o upstream e o prefixo que os provedores verificam. Também exige que nenhuma interação seja protegida (`isProtected`): pacts só cobrem rotas públicas. Escritas protegidas por JWT (`DELETE` de NPS, `populate`/`refresh`, via `adminClient`) ficam fora do contrato.

Fora dos pacts por decisão do design: 429 do gateway (não é do provedor; coberto por `errorHandler.test.ts` e pelos testes do cliente; ação A4 do PM-001), `windfield` e health.

## Regenerar (consumidor)

```bash
cd frontend && npm run test:contract   # reescreve contracts/pacts/*.json
git diff --exit-code contracts/pacts   # o CI falha se o pact commitado estiver desatualizado
```

## Verificar (provedores e gateway)

```bash
cd nps-api && npm run test:contract       # pact-js Verifier + Prisma/PostgreSQL real (Testcontainers)
cd gateway-api && npx jest src/__tests__/pactRouting.test.ts
# weather-api (pact-jvm, PostgreSQL real): mvn verify; sem JDK no host, ver weather-api/README.md
```

Estados de provedor (`given`): os nomes em `frontend/src/__tests__/contract/*.pact.test.ts` são os mesmos de `WeatherApiPactVerificationIT` e `npsPact.verify.test.ts`.

## Verificação negativa (tarefa 4.4)

Para provar que os pacts não são frouxos, um campo foi removido de propósito e revertido em seguida:

- weather-api: `@JsonIgnore` em `temperature` de `CurrentWeatherResponse` → `WeatherApiPactVerificationIT` falhou em `current`, `current by-coords` e `history` ("missing the following keys: temperature").
- nps-api: `npsScore` removido do schema de resposta do `/summary` → verificação falhou em `summary` ("Actual map is missing the following keys: npsScore").
