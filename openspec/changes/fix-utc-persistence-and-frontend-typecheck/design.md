# Design

## Context

O que foi medido durante o apply (o diagnóstico inicial apontava para a query nativa e foi descartado):

- **Teste no H2 com a JVM em -03:** gravar 15:00Z deixa no banco o valor `2025-08-01 15:00:00-03`, ou seja, o relógio UTC rotulado com o offset local. A leitura devolve 18:00Z.
- **O deslocamento vale para todo parâmetro `Instant`,** não só para o INSERT nativo. Os filtros `from`/`to` das consultas derivadas também chegam deslocados, por isso a busca por janela "acertava" antes: os dois erros se cancelavam.
- **Não é o `hibernate.jdbc.time_zone: UTC`.** Sem a propriedade, o deslocamento continua.
- **A causa é o H2 com `PostgreSQLDialect`:** os testes `@DataJpaTest` sobre H2 herdam o dialeto do `application.yml`, e o Hibernate avisa que a versão 2.2.224 não é suportada por esse dialeto. Com `H2Dialect`, o código atual passa com a JVM em -03.
- **PostgreSQL 15 real** (banco descartável no compose, JVM em `America/Sao_Paulo`, código atual): grava 15:00 UTC e a consulta por janela devolve `2025-08-01T15:00:00Z`. Produção está correta, e continuaria correta mesmo com outro `TZ`.
- **Frontend:** os dois testes usam `await import(...)` depois do `vi.mock`. O tsconfig não tem `target`, então o `tsc` rejeita `await` no topo. O Vitest (esbuild) aceita.

## Goals / Non-Goals

**Goals:**
- `mvn clean test` passa em qualquer fuso de máquina.
- Existe uma proteção contra regressão de fuso que roda sempre, inclusive em máquina ou CI em UTC.
- `npm run typecheck` sai limpo no frontend.

**Non-Goals:**
- Mudar código ou configuração de produção, inclusive remover o `dialect` do `application.yml`. Decisão do usuário: mudança só em testes.
- Provar o comportamento contra PostgreSQL real em toda execução (Testcontainers).

## Decisions

### D1. Testes sobre H2 declaram `H2Dialect`

- **Contexto:** o dialeto do PostgreSQL forçado sobre o H2 produz um deslocamento de fuso que não existe em produção.
- **Alternativas:**
  - (a) Remover `dialect` do `application.yml` e deixar o Hibernate detectar. Resolve na raiz, mas mexe em configuração de produção. Fica fora de escopo por decisão do usuário.
  - (b) Criar `src/test/resources/application.yml`. Isso esconderia o `application.yml` principal do classpath de teste inteiro.
  - (c) `spring.jpa.properties.hibernate.dialect=org.hibernate.dialect.H2Dialect` no `@TestPropertySource` de cada teste sobre H2. Hoje há dois: `PostgresWeatherAdapterIdempotencyTest` e o novo `PostgresWeatherAdapterNonUtcTimeZoneTest`.
- **Escolha:** (c).
- **Consequências:** o `ON CONFLICT DO NOTHING` continua funcionando porque a URL usa `MODE=PostgreSQL`. Um teste novo sobre H2 precisa repetir a propriedade, o que fica registrado na skill `weather-api-patterns`.

### D2. Execução surefire com a JVM iniciada fora de UTC

- **Contexto:** trocar `TimeZone.setDefault` dentro do teste não reproduz o defeito, porque o Hibernate fixa o fuso ao montar o contexto. Só uma JVM que já *sobe* fora de UTC reproduz.
- **Escolha:**
  - Uma `execution` `non-utc-timezone` do `maven-surefire-plugin`, com `argLine -Duser.timezone=America/Sao_Paulo`, incluindo só `**/*NonUtcTimeZoneTest.java`. A execução padrão exclui esse padrão.
  - O teste confere no `@BeforeEach` que o fuso não é UTC, para não passar trivialmente.
- **Consequências:**
  - `mvn test` dispara um fork a mais, de poucos segundos.
  - Passar `-Duser.timezone=...` na linha de comando do Maven anula o `argLine` desse fork. Isso fica documentado no `pom.xml` e na skill.
- **Validação do guarda:** com `PostgreSQLDialect` o teste falha (+3 h). Com `H2Dialect` ele passa. Ele detecta exatamente a regressão de ambiente encontrada.

### D3. Frontend: import estático com `vi.hoisted`, sem mudar o tsconfig

- **Alternativas:**
  - (a) `"target": "ES2017"` no tsconfig. Afeta a configuração que o Next usa no build.
  - (b) Excluir `__tests__` do tsconfig. Os testes deixariam de ser checados.
  - (c) Declarar os mocks com `vi.hoisted(() => ({ mockGet: vi.fn(), ... }))` e importar o módulo estaticamente. O `vi.mock` já é içado pelo Vitest.
- **Escolha:** (c).
- **Complemento:** o script `typecheck` entra em `package.json` e na regra de lint obrigatório.

## Risks / Trade-offs

- **[Risco]** O H2 com `H2Dialect` também não é o PostgreSQL. → A diferença de fuso foi medida contra o PostgreSQL 15 real, e lá o código está correto. Testcontainers fica como evolução futura, se surgir outra divergência H2 × PostgreSQL.
- **[Trade-off]** A propriedade de dialeto repetida em cada teste sobre H2. → São dois testes hoje, e a skill registra a regra.

## Migration Plan

Nada a migrar nem implantar: só testes e tooling mudam. A imagem de produção não precisa de rebuild.
