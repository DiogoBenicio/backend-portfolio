## Why

A chave da OpenWeather entra no bundle do frontend como `NEXT_PUBLIC_OPENWEATHER_API_KEY` e qualquer visitante a lê no JavaScript servido ou nas URLs de requisição do browser. Com ela, terceiros consomem a cota da conta (o que derruba clima, previsão e gap-fill do portfólio com 429) e podem associar abuso à conta do dono.

## What Changes

- **weather-api** ganha três endpoints que hoje o browser faz direto na OpenWeather:
  - `GET /api/v1/weather/current/by-coords?lat=&lon=` — clima atual por coordenadas (popup do marcador no mapa), sem persistir.
  - `GET /api/v1/weather/geocode?q=` — busca de cidades (autocomplete do `CitySearch`).
  - `GET /api/v1/weather/geocode/reverse?lat=&lon=` — cidade mais próxima de um ponto (clique no mapa).
  - Cache em memória curto para os três, para proteger a cota compartilhada.
- **nginx** passa a servir os tiles meteorológicos em `/tiles/owm/<camada>/<z>/<x>/<y>.png`, injetando a chave no servidor, com whitelist de camadas, cache local e limite por IP. A chave entra no container em tempo de execução, não mais como build arg.
- **gateway-api**: as rotas de coordenadas e geocoding ganham um limite próprio por IP, mais baixo que o global.
- **frontend** troca as quatro chamadas diretas pelos endpoints acima e pelo proxy de tiles; remove `NEXT_PUBLIC_OPENWEATHER_API_KEY` e a condição `apiKey &&` que esconde camadas e geocoding.
- **Docker/CSP**: remove o build arg dos Dockerfiles e do compose; tira `api.openweathermap.org` e `tile.openweathermap.org` do `connect-src`.
- Verificação de build: o bundle gerado não pode conter a chave.
- Rotação da chave atual depois do deploy, porque ela já foi exposta.

### Fora de escopo

- Ícones `openweathermap.org/img/wn/*.png` (públicos, não usam chave).
- Camada de radar da RainViewer (não usa chave da OpenWeather).
- Autenticação nas rotas públicas e no `DELETE /api/nps/responses/:id` (change própria).
- Trocar de provedor de clima ou de plano da OpenWeather.
- Persistir no histórico as leituras feitas por coordenadas.

## Capabilities

### New Capabilities

- `weather-geocoding`: busca de cidades por nome e geocoding reverso por coordenadas, servidos pela weather-api.
- `weather-map-tiles`: tiles meteorológicos da OpenWeather servidos pelo nginx sem expor a chave.

### Modified Capabilities

- `weather-current-forecast`: novo requisito de clima atual por coordenadas.
- `rate-limiting`: limite próprio para as rotas de coordenadas e geocoding.
- `frontend-dashboard`: novo requisito de que nenhum segredo pode estar no bundle, e o mapa passa a usar só endpoints do próprio domínio.

## Impact

- **Serviços afetados:** weather-api, gateway-api, nginx, frontend. Não afeta nps-api, postgres nem infra (OCI).
- **Arquivos principais:** `WeatherController`, `WeatherProviderClient` + `OpenWeatherClientAdapter`, novos use cases em `domain/`; `gateway-api/src/routes/proxyRoutes.ts`; `nginx/nginx.{dev,prod}.conf`, `nginx/docker-entrypoint.sh`, `nginx/security-headers.conf`, `nginx/Dockerfile`; `frontend/Dockerfile`, `docker-compose.yml`; `frontend/src/hooks/useWeatherByCoords.ts`, `components/weather/CitySearch.tsx`, `components/map/WeatherMap.tsx`, `lib/api/weatherClient.ts`.
- **API:** três endpoints novos em `/api/weather/*` e um caminho novo `/tiles/owm/*`. Nada é removido nem muda de contrato.
- **Operação:** a cota da OpenWeather passa a ser consumida só pelo servidor; o cache do nginx usa disco do container (limitado). Após o deploy, o usuário precisa gerar uma chave nova na OpenWeather e atualizar o `.env` da VM.
