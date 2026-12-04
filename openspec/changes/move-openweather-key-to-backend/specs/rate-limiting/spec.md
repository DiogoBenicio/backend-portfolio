## ADDED Requirements

### Requirement: Limite para consultas que consomem a cota do provedor
O gateway SHALL limitar cada IP a 60 requisições por minuto, somadas, em `/api/weather/current/by-coords`, `/api/weather/geocode` e `/api/weather/geocode/reverse`, com a mesma resposta 429 das demais rotas. OPTIONS SHALL NÃO consumir esse limite.

#### Scenario: Autocomplete normal
- **WHEN** o usuário digita o nome de uma cidade com debounce de 350 ms
- **THEN** as buscas são atendidas sem 429

#### Scenario: Script de geocoding
- **WHEN** um IP faz a 61ª chamada a `/api/weather/geocode` dentro de um minuto
- **THEN** a resposta é HTTP 429 com `retryAfter`
