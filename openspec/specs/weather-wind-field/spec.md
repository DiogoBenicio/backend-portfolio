# weather-wind-field Specification

## Purpose
Fornecer ao mapa do frontend os vetores de vento e as zonas de chuva das principais capitais brasileiras, com cache em memória para poupar a cota da OpenWeather.

## Requirements

### Requirement: Campo de vento das capitais
`GET /api/v1/weather/windfield` SHALL devolver, para a lista fixa de 12 cidades (Uberlândia, São Paulo, Rio de Janeiro, Brasília, Belo Horizonte, Salvador, Fortaleza, Manaus, Porto Alegre, Recife, Curitiba, Goiânia), os componentes de vento (u, v) e a indicação de chuva.

#### Scenario: Primeira consulta
- **WHEN** o mapa pede o campo de vento pela primeira vez
- **THEN** a weather-api consulta a OpenWeather para as 12 cidades e devolve os vetores

### Requirement: Cache de 10 minutos
O resultado do campo de vento SHALL ser reutilizado por 10 minutos a partir da última busca; depois disso a próxima requisição SHALL buscar dados novos. O cache SHALL ser seguro sob concorrência: requisições simultâneas com o cache expirado ou vazio SHALL NÃO disparar buscas duplicadas ao provedor.

#### Scenario: Consultas repetidas
- **WHEN** dois usuários pedem o campo de vento com 3 minutos de diferença
- **THEN** a segunda resposta vem do cache, sem nova chamada à OpenWeather

#### Scenario: Cache expirado
- **WHEN** a última busca tem mais de 10 minutos
- **THEN** a requisição busca dados novos e renova o cache

#### Scenario: Requisições simultâneas com cache frio
- **WHEN** duas requisições chegam ao mesmo tempo com o cache expirado ou vazio
- **THEN** apenas uma busca ao provedor é disparada
- **AND** ambas as respostas usam o mesmo resultado recém-buscado
