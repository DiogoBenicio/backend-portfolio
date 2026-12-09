# Spec Delta

## ADDED Requirements

### Requirement: Cidade casada sem diferença de maiúsculas
Histórico paginado, série de sensores e calendário de disponibilidade SHALL casar o parâmetro `city` com as leituras persistidas sem diferenciar maiúsculas de minúsculas, inclusive em letras acentuadas. Acentos SHALL continuar sendo diferenciados (`Sao Paulo` e `São Paulo` são cidades distintas).

#### Scenario: Caixa diferente no histórico
- **WHEN** há leituras persistidas com `city = "Recife"` e o cliente pede `history?city=RECIFE`
- **THEN** a resposta traz as mesmas leituras de `history?city=Recife`

#### Scenario: Letra acentuada em caixa diferente
- **WHEN** há leituras com `city = "São Paulo"` e o cliente pede `calendar?city=SÃO PAULO&year=…&month=…`
- **THEN** a resposta traz os mesmos dias de `calendar?city=São Paulo`

#### Scenario: Acento diferente não casa
- **WHEN** há leituras apenas com `city = "São Paulo"` e o cliente pede `history?city=Sao Paulo`
- **THEN** a resposta não traz essas leituras

### Requirement: Consultas por cidade sem varredura completa
As consultas de histórico, de série de sensores e de calendário por cidade e intervalo SHALL poder ser atendidas por um índice sobre a cidade normalizada e o timestamp, sem varrer a tabela inteira. A estrutura que garante isso SHALL existir depois de qualquer subida do serviço, tanto num banco vazio quanto num banco já populado, e a subida SHALL ocorrer sem erro de DDL no log.

#### Scenario: Banco vazio
- **WHEN** a weather-api sobe contra um banco sem a tabela `weather_data`
- **THEN** a tabela e o índice sobre cidade normalizada e timestamp existem ao fim da subida
- **AND** o log de boot não contém erro de execução de DDL

#### Scenario: Banco existente sem o índice
- **WHEN** a weather-api sobe contra um banco com `weather_data` populada e sem o índice
- **THEN** o índice é criado sem perder nem alterar leituras

#### Scenario: Subida repetida
- **WHEN** a weather-api reinicia com o índice já presente
- **THEN** a subida conclui normalmente, sem erro e sem índice duplicado

#### Scenario: Plano de execução usa o índice
- **WHEN** as consultas de histórico, de série de sensores e de calendário são analisadas com varredura sequencial desabilitada
- **THEN** o plano de cada uma usa o índice sobre cidade normalizada e timestamp
