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
O resultado do campo de vento SHALL ser reutilizado por 10 minutos a partir da última busca; depois disso a próxima requisição SHALL buscar dados novos.

#### Scenario: Consultas repetidas
- **WHEN** dois usuários pedem o campo de vento com 3 minutos de diferença
- **THEN** a segunda resposta vem do cache, sem nova chamada à OpenWeather

#### Scenario: Cache expirado
- **WHEN** a última busca tem mais de 10 minutos
- **THEN** a requisição busca dados novos e renova o cache
