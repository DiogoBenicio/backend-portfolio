# Tasks

## 1. weather-api: testes primeiro (agente: test-engineer)

- [x] 1.1 Escrever o IT `WeatherCityIndexIT` sobre `AbstractPostgresIT`, cobrindo: índice presente em `pg_indexes` após o boot; idempotência (dropar, reexecutar o inicializador, conferir que existe uma vez e que as leituras seguem intactas); `EXPLAIN` com `enable_seqscan = off` das consultas de histórico, sensores e calendário contendo `idx_weather_city_lower_timestamp`. Verificar que ele falha antes da implementação (`mvn verify -Dit.test=WeatherCityIndexIT`)
- [x] 1.2 Acrescentar ao IT de adapter (ou a um novo) os cenários de caixa da spec: `RECIFE` × `Recife` no histórico, `SÃO PAULO` × `São Paulo` no calendário e `Sao Paulo` não casando com `São Paulo`. Verificar com o IT rodando contra o Postgres do Testcontainers

## 2. weather-api: implementação (agente: backend)

- [x] 2.1 Trocar as consultas derivadas `findByCityIgnoreCase…` e `findTop500ByCityIgnoreCase…` por `@Query` JPQL com `lower(w.city) = lower(:city)`, mantendo ordem, limite de 500 e `countQuery` na paginada; ajustar o `PostgresWeatherAdapter`. Verificar com os testes unitários e os ITs existentes verdes (`mvn verify`)
- [x] 2.2 Criar no `adapter.out.postgres` o inicializador que roda `CREATE INDEX IF NOT EXISTS idx_weather_city_lower_timestamp ON weather_data (lower(city), "timestamp")` após a subida, logando ERROR sem derrubar o serviço em falha; remover o `@Index` quebrado de `WeatherEntity`. Verificar com o IT 1.1 verde e sem `Error executing DDL` na saída do `mvn verify`
- [x] 2.3 Rodar o lint e o build da weather-api conforme a skill `service-commands`. Verificar com o build sem avisos novos

## 3. Integração local (agente: deploy)

- [x] 3.1 `docker compose up --build -d weather-api` e conferir no Postgres local (`select indexname from pg_indexes where tablename = 'weather_data'` em `weather_db`) que o índice existe e que `docker compose logs weather-api` não tem `Error executing DDL`
- [x] 3.2 Rodar `npm run test:contract` no frontend e a verificação de provedor da weather-api (`-Dit.test=WeatherApiPactVerificationIT`). Verificar com os pacts verdes e `contracts/pacts` sem diff

## 4. Fechamento

- [x] 4.1 Revisão com o `reviewer` e `openspec validate --all --strict`. Verificar com zero achados bloqueantes e validação verde (reviewer em 2026-12-08: 0 bloqueantes; 3 achados de teste corrigidos, mutação com `upper` derruba 2 ITs)

## Workflow follow-up

- Deploy em produção só com pedido explícito (skill `prod-deploy`). Depois, conferir `select indexname from pg_indexes where tablename = 'weather_data'` em `weather_db` na VM e o log de boot sem erro de DDL.
- Arquivar com `/openspec-archive-change` após a verificação em produção.
