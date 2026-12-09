# Design

## Context

- A `weather_data` é gerida por `ddl-auto: update`, nos profiles padrão e `docker`. Não há ferramenta de migração.
- `WeatherEntity` declara `@Index(columnList = "lower(city), timestamp")`. O Hibernate 6 cita a expressão como identificador (`"lower(city)"`), o Postgres responde `column "lower(city)" does not exist` e o `update` só loga um WARN e segue.
- O mesmo WARN aparece nos ITs com Testcontainers.
- Em produção existem só `weather_data_pkey` e `idx_weather_city_timestamp (city, timestamp)`, com 1.835 linhas e 640 kB.
- Consultas por cidade no `WeatherJpaRepository`:
  - `findByCityIgnoreCaseAndTimestamp…` (histórico paginado) e `findTop500ByCityIgnoreCase…OrderByTimestampAsc` (sensores) são derivadas. O Spring Data gera `upper(city) = upper(?)` nelas.
  - `findDaysWithData` (calendário) é nativa, com `LOWER(city) = LOWER(:city)`.
- `findDistinctCities` não filtra por cidade e fica como está.

## Goals / Non-Goals

**Goals:**
- Uma única expressão de comparação de cidade nas três consultas, coberta por um índice funcional que de fato existe.
- Criação do índice idempotente e automática, sem passo manual de deploy.
- Prova automatizada, com Postgres real, de que o índice existe e é usado.

**Non-Goals:**
- Reescrever a gestão de schema. O `ddl-auto: update` continua criando a tabela.
- Ajustes de performance além desse índice, como `VACUUM`, particionamento ou cache.

## Decisions

### D1. Padronizar em `lower(city)`
- **Contexto:** as derivadas usam `upper`, a nativa usa `lower`. Um índice funcional só serve à expressão idêntica.
- **Alternativas:**
  - (a) Indexar `upper(city)` e trocar a nativa para `UPPER`. Mantém as derivadas, mas amarra o índice a um detalhe de geração do Spring Data, que pode mudar.
  - (b) Dois índices, um em `upper` e outro em `lower`. Dobra a escrita e o espaço sem ganho.
  - (c) Trocar as duas derivadas por `@Query` em JPQL com `lower(w.city) = lower(:city)`.
- **Escolha:** (c). A expressão fica explícita no código e igual à da nativa. O nome do índice existente na intenção original (`idx_weather_city_lower_timestamp`) é preservado.
- **Consequências:**
  - O histórico paginado precisa de `countQuery` explícita com a mesma expressão.
  - A consulta de sensores mantém o limite de 500 linhas e a ordem crescente: `ORDER BY timestamp ASC` e `Limit.of(500)` ou `Pageable` de 500.
  - Os nomes dos métodos do repositório mudam. Só o `PostgresWeatherAdapter` os chama.

### D2. Criar o índice por DDL explícito na subida, dentro do adapter Postgres
- **Contexto:** o `@Index` não suporta expressão de forma portátil no Hibernate 6.
- **Alternativas:**
  - (a) `schema.sql` com `spring.sql.init.mode=always` e `spring.jpa.defer-datasource-initialization=true`. É declarativo, mas o `defer` muda a ordem de inicialização de toda a aplicação e o `sql.init` passa a rodar em todo profile, inclusive nos `@DataJpaTest`.
  - (b) Flyway com baseline do schema atual. É o caminho certo a longo prazo e cabe na VM, porque roda só no boot. Porém exige escrever o baseline, trocar `ddl-auto` para `validate` e coordenar o primeiro deploy, o que é escopo bem maior que este bug.
  - (c) Um componente no `adapter.out.postgres` que, em `ApplicationReadyEvent` (ou num `ApplicationRunner`), executa via `JdbcTemplate`: `CREATE INDEX IF NOT EXISTS idx_weather_city_lower_timestamp ON weather_data (lower(city), "timestamp")`.
- **Escolha:** (c). Roda depois que o Hibernate criou a tabela, é idempotente por construção, fica no adapter onde o detalhe de banco pertence (hexagonal) e é testável isoladamente. (b) fica registrada como evolução natural, junto com a change `upgrade-weather-api-spring-boot-4`.
- **Consequências:**
  - Sem `CONCURRENTLY`, porque o comando não roda dentro de transação e a tabela é pequena. O lock de escrita dura milissegundos.
  - Uma falha no `CREATE INDEX` é logada como ERROR e não derruba o serviço, porque o índice é otimização e não correção. O IT garante que ele existe.
  - O `@Index` quebrado é removido da entidade. O `idx_weather_city_timestamp` continua declarado.

### D3. Verificar o uso do índice por `EXPLAIN` num IT
- **Contexto:** com poucas linhas, o planner prefere seq scan mesmo com índice.
- **Escolha:**
  - Um IT sobre `AbstractPostgresIT` popula algumas leituras, executa `SET enable_seqscan = off` na mesma conexão e roda `EXPLAIN` das três consultas. O SQL que o Hibernate gera para as JPQL é capturado com `spring.jpa.show-sql` ou reproduzido em SQL nativo equivalente.
  - O teste exige `idx_weather_city_lower_timestamp` no plano.
  - O mesmo IT confere em `pg_indexes` que o índice existe depois do boot. Um segundo caso dropa o índice e roda o inicializador de novo, provando a idempotência num "banco existente".
- **Alternativa:** medir tempo. Foi descartada por ser frágil e dependente da máquina.

## Risks / Trade-offs

- **[Risco]** `lower` e `upper` diferem em casos raros de Unicode (`ß`, `İ`), e uma busca que casava pode deixar de casar. → Nomes de cidade do domínio são em português ou espanhol, onde as duas expressões são equivalentes para letras acentuadas. Um cenário da spec cobre `SÃO PAULO`. Os testes existentes de busca seguem verdes.
- **[Risco]** O EXPLAIN de JPQL depende do SQL gerado pelo Hibernate. → O teste compara o plano das consultas reais disparadas pelo repositório, capturadas com o `StatementInspector` do Hibernate, ou de SQL nativo idêntico declarado no próprio teste. O que ficar mais simples na implementação vale, desde que exercite a expressão `lower(city)`.
- **[Trade-off]** Sem Flyway, o schema continua implícito. → Registrado como alternativa (D2b), sem dívida nova: o inicializador some quando houver migração.

## Migration Plan

1. Deploy normal da weather-api. Na subida, o índice é criado em produção, num `weather_data` de 640 kB.
2. Verificar com `select indexname from pg_indexes where tablename = 'weather_data'` em `weather_db` que `idx_weather_city_lower_timestamp` aparece e que o log de boot não tem `Error executing DDL`.
3. **Rollback:** reverter o commit. O índice extra é inofensivo para a versão anterior e pode ficar, ou ser removido com `DROP INDEX IF EXISTS idx_weather_city_lower_timestamp`.
