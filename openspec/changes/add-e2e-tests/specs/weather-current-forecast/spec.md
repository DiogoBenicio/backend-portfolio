## ADDED Requirements

### Requirement: URL base do provedor configurável
A weather-api SHALL aceitar `OPENWEATHER_BASE_URL` para definir a URL base da OpenWeather, com o mesmo valor padrão de hoje (`https://api.openweathermap.org/data/2.5`) quando ausente. O geocoding SHALL derivar da origem dessa URL. A chave continua obrigatória e o log SHALL continuar mascarando `appid=`.

#### Scenario: Sem a variável
- **WHEN** a weather-api sobe sem `OPENWEATHER_BASE_URL`
- **THEN** o clima e o geocoding usam `https://api.openweathermap.org`

#### Scenario: Apontando para um stub
- **WHEN** `OPENWEATHER_BASE_URL=http://wiremock:8080/data/2.5` e a chave é `ci-fake-key`
- **THEN** `current` e `geocode` chamam `http://wiremock:8080/data/2.5/weather` e `http://wiremock:8080/geo/1.0/direct`

#### Scenario: Chave ausente com URL customizada
- **WHEN** a chave está vazia e a URL base é customizada
- **THEN** a inicialização falha com a mesma mensagem de chave obrigatória
