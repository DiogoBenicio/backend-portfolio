# Proposal

## Why

O painel de clima (`/dashboard/weather`) quebra inteiro com "Application error: a client-side exception has occurred" quando uma chamada à API falha. A causa raiz tem dois lados que se somam: o backend devolve HTTP 500 no gap-fill do endpoint `/sensors` (violação de chave primária `weather_data_pkey` ao reinserir slots já existentes) e demora mais que o timeout do cliente; e o frontend está configurado para lançar qualquer erro de query (`throwOnError: true` global) sem nenhum Error Boundary, transformando uma falha de rede ou um 500 num crash da árvore React inteira. O usuário precisa ver um estado de erro tratado, não uma tela quebrada.

## What Changes

- **Frontend — resiliência a falhas**: desligar `throwOnError` global (passar a `false`), tratar `isError`/`isLoading` na UI dos dashboards, criar um Error Boundary de rota (`app/error.tsx`) como rede de segurança, garantir `throwOnError: false` também nos hooks de map e nps, e corrigir o estado em que a página fica silenciosamente vazia quando `errorCurrent` é um `RateLimitError`.
- **weather-api — gap-fill idempotente**: persistir os slots ausentes do `/sensors` de forma idempotente (upsert / `ON CONFLICT (id) DO NOTHING`), eliminando o HTTP 500 de chave duplicada quando o gap-fill roda sobre dados já gravados (ex.: após restart).
- **weather-api — falhas de provedor previsíveis**: mapear resposta vazia/inválida do provedor (hoje `IllegalStateException` → 500) para HTTP 502; adicionar `.timeout()` explícito nas chamadas `WebClient` para que um provedor lento não segure o thread de request além do orçamento; validar `OPENWEATHER_API_KEY` no startup (fail-fast) para não degradar silenciosamente.
- **weather-api — cache de wind-field seguro para concorrência**: eliminar a race condition no cache do `GetWindFieldService` (duas requisições simultâneas disparando buscas duplicadas ao provedor).
- **Cadeia de timeouts alinhada** (suporte, detalhado em design.md): ordenar os timeouts de frontend axios, gateway e `WebClient` da weather-api para que a camada interna estoure antes das externas e o erro chegue tratado em vez de virar crash.
- **Fora de escopo**: migração da OpenWeather key para o backend (já tratada na change `move-openweather-key-to-backend`); hardening de segurança de configuração (health `show-details`, `ddl-auto`, CSP `script-src`, CORS, `@db.VarChar`); qualquer mudança de layout/visual do painel.

## Capabilities

### New Capabilities

Nenhuma. Esta change corrige comportamento de capabilities existentes.

### Modified Capabilities

- `frontend-dashboard`: adiciona requisito de que o dashboard SHALL tratar falhas de API (erro/carregamento) e SHALL NÃO quebrar a página inteira diante de erro de query ou timeout, com Error Boundary de rota.
- `weather-history`: o requisito de gap-fill do `/sensors` passa a exigir persistência idempotente dos slots ausentes (reexecução não falha nem duplica).
- `weather-current-forecast`: falhas de provedor passam a incluir resposta vazia/inválida → 502 e timeout explícito na chamada externa; e o serviço SHALL falhar no startup se a API key estiver ausente/vazia.
- `weather-wind-field`: o cache de 10 minutos passa a exigir segurança sob concorrência (sem buscas duplicadas simultâneas).

## Impact

- **frontend**: `src/app/providers.tsx` (QueryClient `throwOnError`), novo `src/app/error.tsx` (e/ou `src/app/dashboard/error.tsx`), `src/app/dashboard/weather/page.tsx` e hooks de weather/map/nps, `src/lib/api/weatherClient.ts` (timeout do axios).
- **weather-api**: `GetWeatherSensorsService` + `PostgresWeatherAdapter`/`WeatherJpaRepository` (upsert), `GlobalExceptionHandler` + `OpenWeatherClientAdapter`/`OpenMeteoClientAdapter` (502 e `.timeout()`), `UseCaseConfig`/propriedades (fail-fast da key), `GetWindFieldService` (sincronização).
- **gateway-api / nginx**: ajuste dos valores de timeout de proxy para alinhar a cadeia (sem mudança de contrato de rota).
- **APIs / contrato**: nenhuma rota nova; respostas de erro passam a seguir melhor o contrato `{ status, error, message }` (502 em vez de 500 em casos de provedor).
- **Serviços afetados**: frontend, weather-api, gateway-api, nginx. Não afeta nps-api (apenas garante que seu dashboard também não quebre), postgres (schema inalterado) nem infra.
