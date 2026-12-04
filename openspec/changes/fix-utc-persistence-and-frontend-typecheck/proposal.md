# Proposal

## Why

O teste `PostgresWeatherAdapterIdempotencyTest.shouldPersistNullableFields` falha em qualquer máquina cujo fuso não seja UTC: grava 15:00Z e lê 18:00Z. A investigação mostrou que o defeito está no **ambiente de teste**, não em produção. O teste roda no H2, mas herda do `application.yml` o `PostgreSQLDialect`. Nessa combinação, todo parâmetro `Instant` chega deslocado pelo fuso da JVM: o do INSERT e também o do filtro das consultas. Contra um PostgreSQL 15 real, com a JVM em `America/Sao_Paulo`, o código atual grava e lê o instante correto.

No frontend, `tsc --noEmit` falha em dois arquivos de teste que usam `await` no topo do módulo, e o tsconfig não define um `target` que permita isso. Isso esconde erros de tipo novos, porque o comando já sai com erro.

## What Changes

- **weather-api (testes):** os testes de persistência sobre H2 usam o dialeto do H2, e não o do PostgreSQL herdado do `application.yml`.
- **weather-api (testes):** uma execução extra do surefire roda os testes `*NonUtcTimeZoneTest` numa JVM iniciada em `America/Sao_Paulo`, para garantir que gravar e consultar não dependem do fuso.
- **frontend:** `weatherClient.test.ts` e `npsClient.test.ts` passam a usar import estático com `vi.hoisted`, sem `await` no topo.
- **frontend:** novo script `typecheck` (`tsc --noEmit`), que passa a valer como verificação obrigatória junto com o lint.

Fora de escopo:
- Qualquer mudança de código ou configuração de produção da weather-api: query, entidade, `application.yml` e Dockerfile.
- Migrar ou corrigir dados. Produção grava certo, como medido contra o PostgreSQL real.
- Testcontainers ou outra dependência nova.
- Os demais serviços: gateway-api, nps-api, nginx, postgres e infra.

## Capabilities

### New Capabilities

Nenhuma.

### Modified Capabilities

- `weather-history`: torna explícito, com teste de regressão, que os instantes persistidos não dependem do fuso do processo. O comportamento atual já atende; a mudança fixa o contrato.

## Impact

- **Serviços afetados:** weather-api (só testes e `pom.xml`) e frontend (só testes e tooling).
- **weather-api:**
  - `pom.xml`: execução `non-utc-timezone` do surefire.
  - `PostgresWeatherAdapterIdempotencyTest`.
  - Novo `PostgresWeatherAdapterNonUtcTimeZoneTest`.
- **frontend:**
  - `src/__tests__/weatherClient.test.ts` e `src/__tests__/npsClient.test.ts`.
  - `package.json`: novo script `typecheck`.
- **Sem mudança de contrato HTTP**, sem rebuild obrigatório de produção e sem dependência nova.
