## MODIFIED Requirements

### Requirement: Atualização forçada
`POST /api/v1/weather/refresh` com corpo `{ "city": "..." }` SHALL buscar o clima atual da cidade, persistir e devolver a leitura, com as mesmas regras de validação de `current`. Pelo gateway (`POST /api/weather/refresh`) a rota SHALL exigir token de administrador.

#### Scenario: Refresh de cidade válida
- **WHEN** o administrador envia `POST /api/weather/refresh` com `{ "city": "Curitiba" }`
- **THEN** a resposta é HTTP 200 com o clima atual de Curitiba e a leitura é persistida

#### Scenario: Refresh anônimo
- **WHEN** um cliente sem token envia `POST /api/weather/refresh`
- **THEN** a resposta é HTTP 401 e a OpenWeather não é consultada
