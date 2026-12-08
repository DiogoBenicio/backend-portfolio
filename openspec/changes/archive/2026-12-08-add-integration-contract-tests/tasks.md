## 1. weather-api: persistência em Postgres real (agente: backend)

- [x] 1.1 Adicionar `testcontainers` (`postgresql`, `junit-jupiter`) e `spring-boot-testcontainers`, `maven-failsafe-plugin`, e criar a classe base `AbstractPostgresIT` com container singleton `postgres:15-alpine` e `@ServiceConnection`; verificar com `mvn -B verify -Dit.test=AbstractPostgresIT` rodando num IT de fumaça que lê `select 1`
- [x] 1.2 Migrar `PostgresWeatherAdapterIdempotencyTest` para `PostgresWeatherAdapterIdempotencyIT` e verificar com `mvn verify` que os cenários de reexecução de slot passam no Postgres real
- [x] 1.3 Migrar `PostgresWeatherAdapterNonUtcTimeZoneTest` para `...NonUtcTimeZoneIT`, mover a execução de fuso do surefire para uma execução do failsafe com `-Duser.timezone=America/Sao_Paulo` (default exclui `*NonUtcTimeZoneIT`) e remover o override de dialeto H2; verificar com `mvn verify` e confirmando no log que o IT roda com offset não zero
- [x] 1.4 Remover a dependência `h2` do `pom.xml` e `src/test/resources/application-test.yml`; verificar com `mvn -B verify` verde e `grep -ri h2 weather-api/pom.xml weather-api/src` sem resultados
- [x] 1.5 Documentar o comando local (Maven em container com `/var/run/docker.sock` e `TESTCONTAINERS_HOST_OVERRIDE`) em `weather-api/README.md` e na skill `service-commands`; verificar rodando o comando documentado do zero

## 2. nps-api: repositório em Postgres real (agente: backend)

- [x] 2.1 Adicionar `@testcontainers/postgresql`, `vitest.integration.config.ts` (`include: src/integration/**/*.test.ts`, `testTimeout` e `hookTimeout` de 120 s) e o script `test:integration`; verificar com `npm run test:integration` e `npm test` sem alcançar o novo diretório
- [x] 2.2 Escrever `src/integration/PrismaNpsResponseRepository.integration.test.ts`: sobe o container, roda `npx prisma migrate deploy` com `DATABASE_URL` do container e cobre create, list com paginação e filtro por `page`, summary e delete (inclusive id inexistente); verificar com `npm run test:integration`

## 3. Contrato: consumidor no frontend (agente: test-engineer)

- [x] 3.1 Adicionar `@pact-foundation/pact` ao frontend e o script `test:contract` (`vitest run src/__tests__/contract`); verificar com `npm run test:contract` executando um teste vazio sem erro
- [x] 3.2 Escrever `src/__tests__/contract/weatherClient.pact.test.ts` (`// @vitest-environment node`, `NEXT_PUBLIC_WEATHER_API_URL` = `<mock>/api/weather`, import dinâmico do cliente) cobrindo os 10 métodos de `weatherApi` com matchers de tipo; verificar com `npm run test:contract` gerando `contracts/pacts/frontend-weather-api.json`
- [x] 3.3 Escrever `npsClient.pact.test.ts` para `submit`, `getSummary`, `listResponses` e `deleteResponse`; verificar com `npm run test:contract` gerando `frontend-nps-api.json`
- [x] 3.4 Commitar os pacts gerados e criar `contracts/README.md` (como regenerar, como verificar, convenção do path público); verificar com `npm run test:contract` seguido de `git diff --exit-code contracts/pacts` limpo (commit 070355c)

## 4. Contrato: provedores e gateway (agente: backend)

- [x] 4.1 weather-api: `WeatherApiPactVerificationIT` com `pact-jvm` (provider JUnit5), `@SpringBootTest(RANDOM_PORT)`, `@MockBean` do `WeatherProviderClient`, `@TargetRequestFilter` com as regras de reescrita e `@State` para os dados; verificar com `mvn verify` mostrando as 10 interações verificadas
- [x] 4.2 nps-api: `src/integration/npsPact.verify.test.ts` com o `Verifier` do pact-js sobre `buildServer` + Prisma real, `requestFilter` com a reescrita e `stateHandlers` que semeiam via Prisma; script `test:contract`; verificar com `npm run test:contract`
- [x] 4.3 gateway-api: `src/__tests__/pactRouting.test.ts` que lê `contracts/pacts/*.json`, aplica `resolveUpstream` a cada `request.path` e confere upstream e prefixo; verificar com `npm test` na gateway-api e, alterando `routeConfig.ts` de propósito, ver o teste falhar e reverter
- [x] 4.4 Verificação negativa: remover temporariamente um campo da resposta de `current` e outro de `/summary` e confirmar que as duas verificações falham; reverter e registrar o resultado no `contracts/README.md`

## 5. CI (agente: deploy)

- [x] 5.1 Em `.github/workflows/ci.yml`, garantir que o job `weather-api` (`mvn verify`) rode os ITs com Docker e adicionar o passo `npm run test:integration` ao job `nps-api`; verificar com `actionlint` e um run de pull request verde (weather-api e nps-api (test:integration) verdes no run 48163319681)
- [ ] 5.2 Adicionar o job `contract` (frontend `test:contract` → `git diff --exit-code contracts/pacts` → provedores e teste do gateway) e incluí-lo em `needs` do `deploy`; verificar com `actionlint` e um PR de teste que altera o `weatherClient` sem commitar o pact, esperando o job falhar — **implementado; a verificação no GitHub Actions fica para o primeiro push**
- [ ] 5.3 Medir o tempo adicional do CI e anotar no README (seção CI/CD); verificar comparando a duração de dois runs — **implementado; a verificação no GitHub Actions fica para o primeiro push**

## 6. Fechamento (agente: operador)

- [x] 6.1 Confirmar que `add-ci-cd-pipeline` está mergeada na `main` antes de aplicar o grupo 5; verificar com `git log origin/main -- .github/workflows/ci.yml`
- [x] 6.2 Conferir `openspec validate --all --strict` e atualizar o README (números de testes e menção a contrato) e o `README.en.md` se já existir; verificar com os dois validados

## Pendências no arquivamento (2026-12-08)

As tarefas ainda abertas acima dependem do dono ou de um run real do GitHub Actions e foram consolidadas em [`docs/runbooks/pendencias-operador.md`](../../../../docs/runbooks/pendencias-operador.md).
