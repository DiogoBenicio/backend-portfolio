## ADDED Requirements

### Requirement: Segredos fora dos logs
Nenhum serviço SHALL gravar em log chaves de API, senhas ou URLs de provedor que contenham credenciais. Na weather-api, toda saída de log SHALL ter o valor de `appid=` mascarado, inclusive em stack traces, e falhas da OpenWeather SHALL ser registradas apenas com status, tipo de erro e endpoint da própria API.

#### Scenario: Provedor responde erro
- **WHEN** a OpenWeather responde 500 a uma consulta de clima atual
- **THEN** o log da weather-api registra o status e o endpoint `/api/v1/weather/current`, sem a URL do provedor e sem a chave

#### Scenario: Provedor inacessível
- **WHEN** a conexão com a OpenWeather é recusada ou expira durante `/geocode`
- **THEN** a resposta é HTTP 504 e o log não contém `appid=` seguido da chave

#### Scenario: Exceção não tratada com a URL na mensagem
- **WHEN** uma exceção inesperada carrega `...?appid=<chave>` na mensagem ou no stack trace
- **THEN** a linha de log mostra `appid=***`

#### Scenario: Falha no gap-fill
- **WHEN** a busca de coordenadas falha durante o gap-fill de `/sensors`
- **THEN** o aviso no log informa a cidade e o tipo da exceção, sem a mensagem original
