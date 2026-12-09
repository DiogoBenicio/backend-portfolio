# Proposal

## Why

O índice que deveria acelerar as consultas de histórico por cidade nunca chegou a existir. A weather-api o declara de um jeito que o banco rejeita, e a cada boot loga um erro de DDL que todos aprenderam a ignorar. Em produção, `weather_data` tem só a chave primária e um índice em `(city, timestamp)`, que não serve às consultas sem diferença de maiúsculas. Além disso, as consultas usam duas expressões diferentes para comparar a cidade (`upper` nas derivadas, `lower` na nativa), então nenhum índice único atenderia a todas. Hoje são 1.835 linhas e a lentidão ainda não aparece; ela cresce com cada hora de gap-fill persistida, e o log de boot com erro mascara falhas reais.

## What Changes

- Todas as consultas por cidade da weather-api passam a comparar a cidade com a mesma expressão sem diferença de maiúsculas.
- O índice funcional em `(lower(city), timestamp)` passa a ser criado de forma explícita e idempotente na subida do serviço, tanto em banco vazio quanto no banco de produção existente.
- A declaração de índice que o banco rejeita é removida, e o boot fica sem erro de DDL.
- Um teste de integração com Postgres real prova que as consultas de histórico, de série de sensores e de calendário usam o índice.

**Fora de escopo:**
- Introduzir uma ferramenta de migração de schema (Flyway ou Liquibase). Fica registrada como alternativa no design.
- Busca sem diferença de acentos (`Sao Paulo` × `São Paulo`). O comportamento atual, que diferencia acentos, é mantido.
- Remover o índice `(city, timestamp)` existente.
- Qualquer mudança de API, de contrato (pacts) ou de frontend.

## Capabilities

### New Capabilities

Nenhuma.

### Modified Capabilities

- `weather-history`: passa a especificar que a cidade é casada sem diferença de maiúsculas em histórico, sensores e calendário, e que essas consultas não varrem a tabela inteira.

## Impact

- **Serviços afetados:** weather-api (adapter de saída Postgres: entidade, repositório e inicialização do índice) e postgres (um índice novo em `weather_db.weather_data`).
- **Não afetados:** nginx, frontend, gateway-api, nps-api e infra.
- **API:** nenhuma mudança. Os pacts em `contracts/pacts/` seguem válidos.
- **Operação:** um `CREATE INDEX IF NOT EXISTS` na subida. Em 640 kB ele leva milissegundos. Nenhuma mudança de memória na VM.
