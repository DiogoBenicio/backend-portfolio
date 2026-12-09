# weather-history Specification

## Purpose
Oferecer histórico de clima persistido, séries temporais horárias de sensores com preenchimento automático de lacunas via Open-Meteo, calendário de disponibilidade de dados, lista de cidades conhecidas e carga pontual de uma data.

## Requirements

### Requirement: Histórico paginado
`GET /api/v1/weather/history?city=&from=&to=&page=&size=` SHALL devolver as leituras persistidas da cidade no intervalo, ordenadas por timestamp decrescente. `from` e `to` são ISO-8601 opcionais (default: últimos 7 dias até agora); `page` ≥ 0 (default 0); `size` 1–100 (default 20).

#### Scenario: Sem datas
- **WHEN** o cliente pede `history?city=Recife` sem `from`/`to`
- **THEN** a resposta contém as leituras dos últimos 7 dias, da mais recente para a mais antiga, em páginas de 20

#### Scenario: Página grande demais
- **WHEN** o cliente envia `size=500`
- **THEN** a resposta é HTTP 400 de validação

### Requirement: Série de sensores
`GET /api/v1/weather/sensors?city=&from=&to=` SHALL devolver a série horária de sensores da cidade. `from` e `to` são obrigatórios, `from` SHALL ser anterior a `to` e a janela SHALL ter no máximo 7 dias.

#### Scenario: Janela maior que 7 dias
- **WHEN** o cliente envia um intervalo de 8 dias
- **THEN** a resposta é HTTP 400 com mensagem pedindo para reduzir o intervalo

#### Scenario: `from` depois de `to`
- **WHEN** `from` é posterior a `to`
- **THEN** a resposta é HTTP 400 com a mensagem "'from' deve ser anterior a 'to'."

### Requirement: Preenchimento automático de lacunas
Se faltar qualquer hora já passada no intervalo pedido em `/sensors`, o sistema SHALL buscar o histórico horário no Open-Meteo e persistir apenas os slots ausentes que estejam dentro do intervalo e não sejam futuros. A persistência SHALL ser idempotente (reexecução não falha nem duplica, sem erro de chave). Se o gap-fill falhar, o sistema SHALL devolver os dados existentes com `partial = true`, sem erro HTTP.

#### Scenario: Lacuna preenchida
- **WHEN** o banco não tem leituras das últimas 24 h de uma cidade e o Open-Meteo responde
- **THEN** os slots faltantes são salvos com id determinístico e a resposta traz a série completa com `partial = false`

#### Scenario: Open-Meteo indisponível
- **WHEN** há lacuna e o Open-Meteo falha
- **THEN** a resposta é HTTP 200 com os pontos existentes e `partial = true`

#### Scenario: Coordenadas desconhecidas
- **WHEN** não há leitura prévia da cidade (ou as coordenadas são 0,0)
- **THEN** o sistema obtém latitude/longitude pelo clima atual antes de chamar o Open-Meteo

#### Scenario: Gap-fill reexecutado sobre slots já existentes
- **WHEN** o gap-fill é disparado para um intervalo cujos slots já foram persistidos anteriormente (ex.: após restart do serviço)
- **THEN** a persistência ignora os slots já existentes sem lançar erro de chave duplicada
- **AND** a resposta é HTTP 200 com a série completa, não HTTP 500

### Requirement: Calendário de disponibilidade
`GET /api/v1/weather/calendar?city=&year=&month=` SHALL devolver os dias do mês que têm ao menos uma leitura persistida. `year` SHALL estar entre 2020 e 2100 e `month` entre 1 e 12.

#### Scenario: Mês inválido
- **WHEN** o cliente envia `month=13`
- **THEN** a resposta é HTTP 400 de validação

### Requirement: Cidades com dados
`GET /api/v1/weather/cities` SHALL devolver a lista distinta de cidades que têm leituras persistidas.

#### Scenario: Banco com leituras
- **WHEN** existem leituras de Uberlândia e Recife
- **THEN** a resposta é a lista `["Uberlândia", "Recife"]` (sem repetição)

### Requirement: Carga de uma data
`POST /api/v1/weather/populate?city=&date=YYYY-MM-DD` SHALL rejeitar datas futuras com HTTP 400. Para data passada, SHALL buscar todos os pontos horários do dia no Open-Meteo, persistir e devolver o ponto do meio-dia UTC (ou o primeiro disponível). Para a data de hoje, SHALL buscar o clima atual na OpenWeather e persistir com timestamp do meio-dia UTC. Pelo gateway a rota SHALL exigir token de administrador.

#### Scenario: Data futura
- **WHEN** o cliente envia `date` de amanhã
- **THEN** a resposta é HTTP 400 com "Não é possível popular dados para datas futuras."

#### Scenario: Data passada sem dados no provedor
- **WHEN** o Open-Meteo não devolve pontos para a data
- **THEN** a requisição falha sem persistir nada

#### Scenario: Carga anônima
- **WHEN** um cliente sem token envia `POST /api/weather/populate` pelo gateway
- **THEN** a resposta é HTTP 401 e nenhum provedor é consultado

### Requirement: Seed idempotente
Na subida da stack, o serviço `seed` SHALL popular dados de clima iniciais chamando a API, e repetir o seed SHALL NÃO duplicar registros.

#### Scenario: Segundo `up`
- **WHEN** a stack sobe pela segunda vez
- **THEN** o seed roda de novo e a contagem de leituras por slot não muda

### Requirement: Instantes persistidos independentes do fuso do processo
Toda leitura persistida (gap-fill, carga de data e seed) SHALL guardar o instante exato da medição. O mesmo instante SHALL voltar nas consultas, qualquer que seja o fuso configurado no processo da weather-api. Uma leitura gravada e lida de volta SHALL ter o mesmo instante e o mesmo id determinístico.

#### Scenario: Processo fora de UTC
- **WHEN** a weather-api roda com o fuso `America/Sao_Paulo` e persiste uma leitura de `2025-08-01T15:00:00Z`
- **THEN** uma consulta de `/sensors` que cobre esse horário devolve o ponto com timestamp `2025-08-01T15:00:00Z`, não `18:00:00Z`

#### Scenario: Reexecução no mesmo slot
- **WHEN** um slot já persistido é gravado de novo com o processo fora de UTC
- **THEN** o slot é reconhecido como já existente, sem segundo registro, e o instante armazenado continua o original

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
