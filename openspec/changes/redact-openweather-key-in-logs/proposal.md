## Why

O Spring WebClient inclui a URI completa nas mensagens de exceção, e a weather-api manda a chave da OpenWeather como `?appid=` na query. Quando a OpenWeather falha (status de erro, timeout, conexão recusada), a weather-api grava essas mensagens no log, e a chave vai junto. O log não é público, mas fica na VM e no `docker logs`, e é copiado em diagnósticos — o que anula parte do ganho da change `move-openweather-key-to-backend`.

## What Changes

- **Mascaramento global no Logback:** o padrão de log em `application.yml` passa a aplicar `%replace` em `%m` e `%wEx`, trocando `appid=<valor>` por `appid=***` em toda mensagem e stack trace, de qualquer classe.
- **`GlobalExceptionHandler`:** os handlers de `WebClientResponseException` e `WebClientRequestException` deixam de gravar `ex.getMessage()`; passam a gravar só o status (ou o tipo da causa) e o endpoint da própria API.
- **`OpenWeatherClientAdapter`:** os métodos antigos (`fetchCurrentWeather`, `fetchForecast`, `fetchHourlySnapshots`, `fetchWindFieldData`) passam a usar o mesmo `sanitizedError` dos métodos novos; o log de falha do windfield deixa de usar `ex.getMessage()`.
- **`GetWeatherSensorsService`:** o log de falha do gap-fill grava o tipo da exceção, não a mensagem.

### Fora de escopo

- Trocar a autenticação da OpenWeather de query para header (a API não oferece).
- Logs do nginx e do gateway (já cobertos pela change anterior).
- Agregação/retenção de logs na VM.

## Capabilities

### New Capabilities

_Nenhuma._

### Modified Capabilities

- `error-contract`: novo requisito de que segredos e URLs de provedor com credenciais nunca aparecem em logs.

## Impact

- **Serviços afetados:** weather-api. Nenhuma mudança de API, resposta ou contrato HTTP.
- **Arquivos:** `weather-api/src/main/resources/application.yml`, `adapter/in/web/GlobalExceptionHandler.java`, `adapter/out/openweather/OpenWeatherClientAdapter.java`, `domain/service/GetWeatherSensorsService.java`, testes correspondentes.
- **Operação:** diagnósticos de falha do provedor passam a mostrar status e tipo de erro, não a URL completa.
