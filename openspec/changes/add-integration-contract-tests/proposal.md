## Why

Os testes de persistência da weather-api rodam em H2 e os da nps-api mockam o Prisma: nenhum exercita o PostgreSQL 15 de produção. O próprio histórico mostra o custo: o `PostgresWeatherAdapterNonUtcTimeZoneTest` precisa forçar o dialeto H2 porque o H2 com `PostgreSQLDialect` desloca `Instant` pelo fuso da JVM (change `fix-utc-persistence-and-frontend-typecheck`). Além disso, nada impede o frontend e as APIs de divergirem em silêncio: o contrato entre os clientes (`weatherClient`, `npsClient`) e as APIs só existe na cabeça de quem mexe.

## What Changes

- **Testes de integração com Testcontainers (PostgreSQL 15 real):**
  - weather-api: os testes de persistência que hoje usam H2 (`PostgresWeatherAdapterIdempotencyTest`, `PostgresWeatherAdapterNonUtcTimeZoneTest`) migram para `*IT.java` contra Postgres real, executados pelo `maven-failsafe-plugin` no `mvn verify`. Os testes unitários com Mockito ficam como estão. H2 e `application-test.yml` saem do projeto.
  - nps-api: novo teste do `PrismaNpsResponseRepository` contra Postgres real com `prisma migrate deploy` aplicado, no script `test:integration`.
- **Contrato consumer-driven com Pact, sem broker:**
  - consumidores: `weatherClient` e `npsClient` do frontend geram pacts em `contracts/pacts/` (versionados), escritos no path público `/api/...`;
  - provedores: weather-api (pact-jvm) e nps-api (pact-js verifier) verificam os pacts com a reescrita do gateway aplicada, e um teste do gateway garante que todo path dos pacts resolve para o upstream certo usando o `PATH_REWRITES` real.
- **CI:** o job `weather-api` já roda `mvn verify` (agora com ITs); nps-api e frontend ganham passos de integração e contrato; um job `contract` ordena consumidor → provedores.
- Nova capability `test-quality` com os requisitos de integração e de contrato.

### Fora de escopo

- Pact Broker, `can-i-deploy` e webhooks (pacts ficam no repositório).
- Contrato do gateway com os provedores como consumidor separado, e do nginx.
- Testes end-to-end com a stack inteira e testes de carga.
- Mutation testing e métricas de cobertura (change própria).
- Serviços afetados: weather-api, nps-api, frontend, gateway-api (só um teste novo). Sem mudança em nginx, postgres ou infra.

## Capabilities

### New Capabilities
- `test-quality`: testes de integração contra PostgreSQL real e contrato consumer-driven entre frontend e APIs, ambos obrigatórios no CI.

### Modified Capabilities

## Impact

- Weather-api: `pom.xml` (Testcontainers, failsafe, pact-jvm provider; remove H2), testes `*IT.java`, remoção de `application-test.yml`.
- Nps-api: `package.json` (`@testcontainers/postgresql`, `@pact-foundation/pact`, scripts `test:integration` e `test:contract`), `vitest.integration.config.ts`.
- Frontend: `package.json` (`@pact-foundation/pact`, script `test:contract`), testes em `src/__tests__/contract/`.
- Gateway: `src/__tests__/pactRouting.test.ts`.
- Repositório: `contracts/pacts/*.json` e `contracts/README.md`; `.github/workflows/ci.yml` (changes `add-ci-cd-pipeline` precisa estar mergeada antes).
- Tempo de CI: +2 a 4 min (pull da imagem `postgres:15-alpine` e subida do container por suíte). Custo: US$ 0; nada muda na VM de produção.
