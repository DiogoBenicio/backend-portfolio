## MODIFIED Requirements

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
