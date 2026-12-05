---
name: weather-api-patterns
description: Hexagonal e regras da weather-api (Java 21, Spring Boot, JPA) — camadas, ID determinístico, gap-fill, validação, erros. Use em `weather-api/`.
---

# weather-api — padrões

## Camadas (`src/main/java/com/portfolio/weatherapi/`)

| Pasta | Papel | Regra |
|---|---|---|
| `domain/model` | records imutáveis (`Weather`, `Forecast`, `City`, `SensorsResult`, `CityWindData`) | sem Spring, sem JPA |
| `domain/port/in` | um `*UseCase` por caso de uso (`execute(...)`) | interface fina |
| `domain/port/out` | `WeatherProviderClient`, `HistoricalWeatherClient`, `WeatherDataRepository` | o domínio só conhece estas |
| `domain/service` | implementações dos use cases, **POJOs** sem `@Service` | wiring em `config/UseCaseConfig.java` |
| `adapter/in/web` | `WeatherController`, `GlobalExceptionHandler`, `mapper/WeatherMapper` | só validação + mapeamento |
| `adapter/out/openweather` | clima atual, previsão, windfield (WebClient) | DTOs próprios em `dto/` |
| `adapter/out/openmeteo` | histórico horário (gap-fill) | |
| `adapter/out/postgres` | `PostgresWeatherAdapter`, `WeatherEntity`, `WeatherJpaRepository` | JPA fica aqui |
| `application/dto` | records de resposta (`*Response`, `ErrorResponse`) | |

Use case novo = port in + service + bean em `UseCaseConfig` + endpoint + mapper + teste do service. Nunca injete `JpaRepository` ou WebClient no controller ou no service.

## Invariantes

- **ID determinístico** `{city-slug}-{YYYY-MM-DD-HH}` (slug: NFD sem acento, minúsculo, `[^a-z0-9]`→`-`). Garante idempotência: salvar o mesmo slot duas vezes não duplica. O adapter checa `existsById` antes de salvar.
- Timestamps sempre em **UTC** (`hibernate.jdbc.time_zone: UTC`, `ZoneOffset.UTC`).
- `/sensors`: janela máxima **7 dias**, `from` < `to`; faltando hora no intervalo → gap-fill no Open-Meteo, persiste só slots novos, nunca futuros. Falha no gap-fill devolve o que existe com `partial=true` (não erro).
- `/populate`: data futura → 400; data passada → Open-Meteo (todos os pontos do dia); hoje → OpenWeather salvo no slot do meio-dia UTC.
- `/forecast`: `days` 1–5. `/calendar`: `year` 2020–2100, `month` 1–12.
- `windfield`: 12 capitais fixas, cache em memória de 10 min.
- Parâmetro `city`: `@NotBlank @Size(max=100) @Pattern([a-zA-ZÀ-ÿ0-9 ,.'\-]+)`, sempre `trim()`.

## Contrato de erro

`ErrorResponse.of(status, error, message)` via `GlobalExceptionHandler`; mensagem em pt-BR, nunca stack ou SQL.

| Causa | Status |
|---|---|
| validação / parâmetro ausente / `IllegalArgumentException` | 400 |
| OpenWeather 404 | 404 `City Not Found` |
| OpenWeather 401 | 401 (API key) |
| OpenWeather 429 | 429 |
| outro erro do provedor | 502 |
| provedor inacessível (`WebClientRequestException`) | 504 |
| não tratado | 500 genérico |

## Config

`application.yml` (local) e `application-docker.yml` (profile `docker`, host `postgres`, Hikari pool 5). Banco `weather_db`, `ddl-auto: update` (sem Flyway). JVM limitada: `-Xmx128m`, container `mem_limit 420m`. Actuator `/actuator/health` é o healthcheck.

## Testes

`weather-api-testing` (armadilhas H2/fuso) e `service-commands` (como rodar).
