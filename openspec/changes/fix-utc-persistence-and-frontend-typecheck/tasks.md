# Tasks

## 1. weather-api: guarda de regressão de fuso

- [x] 1.1 (test-engineer) Criar `PostgresWeatherAdapterNonUtcTimeZoneTest` com os cenários "Processo fora de UTC" e "Reexecução no mesmo slot", e a execução `non-utc-timezone` no `pom.xml` (D2). Verificação: com o dialeto herdado (`PostgreSQLDialect`) o teste falha com +3 h, e com `H2Dialect` passa.

## 2. weather-api: dialeto dos testes sobre H2

- [x] 2.1 (test-engineer) Adicionar `spring.jpa.properties.hibernate.dialect=org.hibernate.dialect.H2Dialect` ao `@TestPropertySource` de `PostgresWeatherAdapterIdempotencyTest` (D1). Verificação: `mvn clean test` passa com o fuso da máquina (-03), sem `-Duser.timezone`, incluindo a execução `non-utc-timezone`.
- [x] 2.2 (test-engineer) Registrar na skill `weather-api-patterns` que teste sobre H2 declara `H2Dialect`, e que `-Duser.timezone` na linha de comando anula a execução fora de UTC. Verificação: a skill cita as duas regras.

## 3. frontend: typecheck

- [x] 3.1 (frontend) Reescrever `src/__tests__/weatherClient.test.ts` e `src/__tests__/npsClient.test.ts` com `vi.hoisted` e import estático, sem `await` no topo (D3). Verificação: `npm test` com os mesmos 93 testes passando.
- [x] 3.2 (frontend) Adicionar `"typecheck": "tsc --noEmit"` ao `frontend/package.json`. Verificação: `npm run typecheck` sai com código 0.
- [x] 3.3 (frontend) Incluir `npm run typecheck` na seção "Lint e Formato" do `CLAUDE.md` e na skill `frontend-ui`. Verificação: os dois documentos citam o comando.

## 4. Verificação integrada e lint

- [x] 4.1 (runner) weather-api: `mvn clean test` sem flag de fuso. frontend: `npx prettier --check "src/**/*.{ts,tsx}"`, `npx next lint`, `npm run typecheck` e `npm test`. Verificação: tudo verde.

## Workflow follow-up

- Revisão pelo agente `reviewer` sobre o diff.
- `/openspec-archive-change fix-utc-persistence-and-frontend-typecheck`.
- Nada a implantar em produção.
