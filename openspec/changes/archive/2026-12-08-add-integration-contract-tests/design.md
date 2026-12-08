## Context

A weather-api tem dois testes `@DataJpaTest` sobre H2 (`PostgresWeatherAdapterIdempotencyTest`, `PostgresWeatherAdapterNonUtcTimeZoneTest`), um `application-test.yml` com H2 e um segundo `maven-surefire-plugin` (execução `non-utc-timezone`) que roda `*NonUtcTimeZoneTest` numa JVM em `America/Sao_Paulo`. Em produção o dialeto é `PostgreSQLDialect` com `hibernate.jdbc.time_zone: UTC` e `ddl-auto: update` (sem migrations). A nps-api usa Prisma com uma migration (`20260520013456_init`) e `PrismaNpsResponseRepository.test.ts` com Prisma mockado. O frontend fala com o backend por dois clientes axios (`weatherClient`, `npsClient`) com `baseURL` `/api/weather` e `/api/nps`; o gateway reescreve `/api/weather/*` para `/api/v1/weather/*` (health vira `/actuator/health`) e `/api/nps/*` para `/api/v1/nps/*` em `gateway-api/src/config/routeConfig.ts`. O CI (`add-ci-cd-pipeline`) roda em runners do GitHub, que têm Docker. Localmente o JDK do host está quebrado e o Maven roda no container `maven:3.9-eclipse-temurin-21-alpine`. Motivação: ver proposal.md.

## Goals / Non-Goals

**Goals:** pegar divergências de dialeto, fuso e schema contra o banco real; travar o contrato HTTP entre os clientes do frontend e as APIs; rodar tudo no CI sem infraestrutura extra.
**Non-Goals:** substituir os testes unitários; testar o gateway contra as APIs reais; broker de contratos.

## Decisions

**D1 — Os testes de persistência da weather-api migram de H2 para Testcontainers.**
Contexto: o H2 já enganou a equipe uma vez (deslocamento de `Instant` com dialeto errado, comentado no próprio teste), e o requisito "Instantes persistidos independentes do fuso do processo" (`weather-history`) só vale se for provado no banco que roda em produção (tipo `timestamp` do PostgreSQL, `time_zone: UTC`, índices e a constraint de id). Alternativas: manter H2 e acrescentar ITs só para o fuso (duas fontes de verdade, H2 continua mascarando diferenças de SQL); H2 em `MODE=PostgreSQL` (emula, não reproduz). Escolha: migrar os dois testes para `*IT.java` com `PostgreSQLContainer("postgres:15-alpine")` e `@ServiceConnection`; remover H2 do `pom.xml` e o `application-test.yml`. Os testes Mockito (`PostgresWeatherAdapterTest`) e todos os demais ficam unitários e rápidos. Consequências: ~10 s a mais por suíte (container); exige Docker no ambiente.

**D2 — `*IT.java` no failsafe, com a execução em fuso diferente.**
Escolha: `maven-failsafe-plugin` (`integration-test` + `verify`) para `**/*IT.java`; a execução surefire `non-utc-timezone` é removida e o failsafe ganha uma segunda execução com `argLine=-Duser.timezone=America/Sao_Paulo` para `*NonUtcTimeZoneIT`. A execução padrão exclui esse sufixo. Alternativa: manter o surefire para o teste de fuso; descartada porque ele também passaria a precisar de Docker e ficaria fora da separação unit/integração. `mvn verify` (já usado no CI) roda tudo; `mvn test` roda só unitários. O container é compartilhado por JVM (singleton em classe base `AbstractPostgresIT`) para não subir um Postgres por classe.

**D3 — nps-api: Testcontainers + `prisma migrate deploy`, em script separado.**
Contexto: `ddl-auto`-like (`db push`) esconderia migrations quebradas; produção usa `migrate deploy` no entrypoint. Escolha: `src/integration/PrismaNpsResponseRepository.integration.test.ts` sobe `@testcontainers/postgresql`, roda `npx prisma migrate deploy` com `DATABASE_URL` do container e exercita create, list com paginação, summary e delete reais. Config própria `vitest.integration.config.ts` (`include: src/integration/**`), script `test:integration`; o `vitest.config.ts` existente (`src/test/**`) continua sendo o unitário e não alcança o diretório novo. Alternativa: sufixo no mesmo diretório; descartada para a separação ser por caminho, sem depender de convenção de nome.

**D4 — Pact: pacts escritos no path público `/api/...` e verificados com a reescrita do gateway.**
Contexto: o gateway é pass-through com reescrita, mas o consumidor real (o browser) só enxerga `/api/weather/...` e `/api/nps/...`; é esse o contrato que o frontend depende. Alternativas: (a) pacts no path interno `/api/v1/...`: obrigaria o teste do consumidor a conhecer um detalhe que o frontend desconhece e esconderia uma regra do gateway quebrada; (b) verificar subindo o gateway real na frente de cada provedor: três processos por verificação, mais lento e acopla a verificação ao gateway; (c) o gateway como provedor de um pact próprio: mais um nível, fora de escopo. Escolha: pacts no path público; cada provedor aplica um filtro de requisição equivalente às regras (`/api/weather/(.*)` → `/api/v1/weather/$1`, `/api/weather/health` → `/actuator/health`, `/api/nps/(.*)` → `/api/v1/nps/$1`) — `@TargetRequestFilter` no pact-jvm e `requestFilter` no verifier do pact-js. Para a duplicação das regras não divergir do gateway, um teste Jest em `gateway-api` lê todos os pacts, passa cada `request.path` por `resolveUpstream` (o `PATH_REWRITES` real) e exige que o upstream e o prefixo resultante sejam os esperados pelos filtros dos provedores. Consequência: se alguém mudar `routeConfig.ts`, o teste do gateway falha; se mudar o filtro ou o controller, a verificação do provedor falha.

**D5 — Escopo e granularidade dos pacts.**
Escolha: um pact por consumidor-provedor: `frontend-weather-api.json` (os 10 métodos do `weatherApi`: current, current/by-coords, geocode, geocode/reverse, forecast, history, cities, sensors, calendar, populate) e `frontend-nps-api.json` (submit, getSummary, listResponses, deleteResponse). Matchers de tipo (`like`, `eachLike`, `iso8601DateTime`) em vez de valores fixos, para o contrato exigir forma, não dado. Fora dos pacts: 429 do gateway (não é do provedor; já coberto pelo `errorHandler.test.ts` e pelos testes do cliente), `windfield` (não passa pelo cliente axios) e health. Os testes do consumidor usam `// @vitest-environment node` (axios com adaptador HTTP, sem CORS) e apontam `NEXT_PUBLIC_*_API_URL` para `<mock>/api/weather` e `<mock>/api/nps` antes de importar o cliente, exercitando o cliente real.

**D6 — Pacts versionados em `contracts/pacts/`, sem broker.**
Alternativas: Pact Broker/PactFlow (serviço a mais, fora do free tier da VM ou dependência de SaaS); artefatos do CI (não sobrevivem ao run). Escolha: o consumidor gera os arquivos, que são commitados; o job `contract` roda o consumidor, falha se `git diff --exit-code contracts/pacts` mostrar mudança (pact desatualizado no commit) e só então os dois provedores verificam. Consequência: mudar o contrato é um diff visível no PR, e provedor e consumidor sempre testam o mesmo arquivo.

**D7 — Estados de provedor com dados reais e dependências externas dobradas.**
weather-api: `@SpringBootTest(RANDOM_PORT)` com Postgres do D1 e o port `WeatherProviderClient` (OpenWeather/Open-Meteo) substituído por `@MockBean`, para o teste não depender de rede nem de chave; `@State` insere leituras pelo `WeatherJpaRepository`. nps-api: `buildServer` com `PrismaClient` real no Postgres do D3; o state semeia com Prisma. Nenhum mock do repositório: o que o pact verifica é a resposta que o adapter real produz.

**D8 — Capability `test-quality` nova, e não um ADDED em `infrastructure`.**
`infrastructure` descreve a plataforma de execução (Compose, OCI, deploy). Testes de integração e contrato são comportamento de qualidade com ciclo de vida próprio e vão crescer (mutation, cobertura), então ganham capability própria. O requisito de CI obrigatório já existe em `infrastructure` (change `add-ci-cd-pipeline`); aqui só se acrescenta que os jobs novos fazem parte dele, dentro de `test-quality`.

**D9 — Ambiente local.**
Sem JDK no host, o Maven roda no container; Testcontainers precisa falar com o Docker do host: montar `/var/run/docker.sock` e passar `-e TESTCONTAINERS_HOST_OVERRIDE=host.docker.internal` com `--add-host=host.docker.internal:host-gateway`. O comando fica no `weather-api/README` e na skill `service-commands`. Impacto de memória na VM: nenhum (tudo roda em dev e no CI).

## Risks / Trade-offs

- [Docker indisponível numa máquina de dev] → os testes unitários continuam rodando (`mvn test`, `npm test`); ITs falham com mensagem clara e o CI é a rede de segurança.
- [Pacts frouxos demais, que não pegam nada] → matchers de tipo mas com chaves obrigatórias; revisão dos pacts no PR; um teste que remove um campo de resposta de propósito (verificação negativa) na tarefa 4.4.
- [Regras de reescrita duplicadas em três lugares] → teste do gateway amarra `PATH_REWRITES` aos pacts; filtros dos provedores ficam pequenos e comentados.
- [Pull da imagem Postgres a cada run] → `postgres:15-alpine` (~80 MB) e cache de camadas do runner; custo aceito.
- [Flakiness de containers no CI] → timeouts de startup explícitos (120 s) e wait por `pg_isready` padrão do Testcontainers.

## Migration Plan

1. Mergear `add-ci-cd-pipeline`. 2. Weather-api e nps-api com ITs (sem contrato). 3. Pacts do consumidor commitados. 4. Verificações dos provedores e teste do gateway. 5. Jobs no CI. Rollback: reverter o commit; nenhum dado nem serviço de produção é tocado.

## Open Questions

- Fixar a versão do pact-jvm e do pact-js na primeira implementação (escolher a mais recente estável com suporte a Spring Boot 3.3 e Node 20).
