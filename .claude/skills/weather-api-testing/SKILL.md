---
name: weather-api-testing
description: Armadilhas de teste da weather-api — H2Dialect, fuso não-UTC na execução surefire dedicada, profile test. Use ao escrever ou rodar testes Java.
---

# weather-api — testes

- JUnit 5 + Mockito espelhando o pacote. Service com ports mockados; validação em `WeatherControllerValidationTest`; profile `test` em `src/test/resources/application-test.yml`. Comando: `service-commands`.
- **H2 declara `H2Dialect`** no `@TestPropertySource` (`spring.jpa.properties.hibernate.dialect=org.hibernate.dialect.H2Dialect`). Sem isso herda o `PostgreSQLDialect` e o H2 desloca `Instant` pelo fuso da JVM (-03: grava 15:00Z, lê 18:00Z).
- **Fuso:** `*NonUtcTimeZoneTest` roda na execução surefire `non-utc-timezone` (JVM em `America/Sao_Paulo`). Não passe `-Duser.timezone` ao Maven (anula essa execução). Só ela: `mvn clean test-compile surefire:test@non-utc-timezone`.
