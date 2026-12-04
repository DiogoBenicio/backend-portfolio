# Tasks

## 1. Testes de aceite (agente: test-engineer)

- [x] 1.1 Escrever testes red com `ListAppender` para `GlobalExceptionHandler` (resposta 500 e conexão recusada com `appid=<chave>` na mensagem) e verificar que falham por encontrar a chave no log
- [x] 1.2 Escrever teste red que aplica o padrão de `logging.pattern.console` a uma mensagem e a um stack trace com `appid=` e verificar que falha antes da mudança do padrão

## 2. Implementação (agente: backend)

- [x] 2.1 Aplicar `%replace` em `%m` e `%wEx` no `logging.pattern.console` do `application.yml` e verificar com o teste de 1.2 verde
- [x] 2.2 Ajustar os handlers de `WebClientResponseException` e `WebClientRequestException` para logar só status/tipo e endpoint, e verificar com os testes de 1.1 verdes e `GlobalExceptionHandlerTest` sem regressão
- [x] 2.3 Aplicar `sanitizedError` aos métodos antigos do `OpenWeatherClientAdapter` e trocar o log do windfield para o tipo da exceção, e verificar com teste do adapter mostrando status preservado e mensagem sem a chave
- [x] 2.4 Trocar o log de falha do gap-fill em `GetWeatherSensorsService` para o tipo da exceção e verificar com `GetWeatherSensorsServiceTest` sem regressões novas
- [x] 2.5 Rodar `mvn clean test`, reconstruir com `docker compose up --build -d weather-api`, forçar uma falha do provedor (cidade inexistente via gateway) e verificar com `docker compose logs weather-api | grep appid=` que só aparece `appid=***` ou nada

## Workflow follow-up

- Revisar com o agente `reviewer` (skill `security-checklist`).
- Arquivar com `openspec archive redact-openweather-key-in-logs`.
