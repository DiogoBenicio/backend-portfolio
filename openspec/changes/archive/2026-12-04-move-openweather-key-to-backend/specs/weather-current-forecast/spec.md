## ADDED Requirements

### Requirement: Clima atual por coordenadas
A weather-api SHALL responder `GET /api/v1/weather/current/by-coords?lat=&lon=` com o clima atual da OpenWeather no mesmo formato de `current`, com `lat` entre -90 e 90 e `lon` entre -180 e 180. A leitura SHALL NÃO ser persistida e SHALL ser reutilizada por 10 minutos para as mesmas coordenadas arredondadas a 2 casas decimais.

#### Scenario: Marcador no mapa
- **WHEN** o frontend pede `current/by-coords?lat=-23.55&lon=-46.63`
- **THEN** a resposta é HTTP 200 com o clima atual daquele ponto e nada é gravado em `weather_db`

#### Scenario: Ponto sem nome de cidade
- **WHEN** o provedor devolve o clima de um ponto no oceano com nome vazio
- **THEN** a resposta é HTTP 200 com `city` vazio e nenhum registro é criado

#### Scenario: Cliques próximos
- **WHEN** dois cliques caem em `-23.551,-46.633` e `-23.554,-46.629` em menos de 10 minutos
- **THEN** o segundo é atendido pelo cache, sem nova chamada ao provedor

#### Scenario: Longitude inválida
- **WHEN** o frontend envia `lon=200`
- **THEN** a resposta é HTTP 400 de validação
