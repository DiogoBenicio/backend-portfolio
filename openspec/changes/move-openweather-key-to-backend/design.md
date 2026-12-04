## Context

Hoje a chave da OpenWeather (`OPENWEATHER_API_KEY` do `.env`) chega ao frontend como build arg `NEXT_PUBLIC_OPENWEATHER_API_KEY` (`docker-compose.yml` → `nginx/Dockerfile` → `next build`) e é usada em quatro chamadas feitas pelo browser:

| Onde | Chamada | Uso |
|---|---|---|
| `hooks/useWeatherByCoords.ts` | `api.openweathermap.org/data/2.5/weather?lat&lon` | popup do marcador no mapa |
| `components/weather/CitySearch.tsx` | `geo/1.0/direct?q&limit=6` | autocomplete (debounce 350 ms, dedup por nome+país) |
| `components/map/WeatherMap.tsx` (`MapClickHandler`) | `geo/1.0/reverse?lat&lon&limit=1` | nome da cidade no clique |
| `components/map/WeatherMap.tsx` (`WeatherLayers`) | `tile.openweathermap.org/map/<camada>/{z}/{x}/{y}.png?appid` | camadas precipitação/vento/temperatura/pressão |

Além disso, `WeatherMap` esconde as camadas e o geocoding quando `apiKey` está vazio, e `VelocityLayer` recebe `apiKey` como prop.

A weather-api já fala com a OpenWeather pelo port `WeatherProviderClient` (`fetchCurrentWeather`, `fetchForecast`, `fetchWindFieldData`) e já traduz erros do provedor no `GlobalExceptionHandler`. O plano gratuito da OpenWeather permite cerca de 60 chamadas por minuto, e essa cota passa a ser compartilhada por todos os visitantes.

## Goals / Non-Goals

**Goals:** nenhuma chave no bundle nem em requisição feita pelo browser; manter todas as funções do mapa e da busca; proteger a cota compartilhada; não consumir memória relevante da VM.

**Non-Goals:** autenticação de usuários, troca de provedor, persistir leituras por coordenadas, mudar o radar da RainViewer.

## Decisions

**D1 — Clima por coordenadas e geocoding na weather-api (não no gateway).**
Contexto: o gateway é SOA de roteamento e a weather-api já é dona da integração com a OpenWeather. Alternativas: rotas novas no gateway chamando a OpenWeather; proxy genérico `/api/owm/*` com a chave injetada. Escolha: três use cases novos na weather-api (`GetCurrentWeatherByCoordsUseCase`, `GeocodeCityUseCase`, `ReverseGeocodeUseCase`), métodos novos no `WeatherProviderClient` e no `OpenWeatherClientAdapter`, DTO `GeoLocationResponse`. Consequências: reaproveita WebClient, timeouts e mapeamento de erros; um proxy genérico exporia a conta inteira da OpenWeather (qualquer endpoint) e por isso foi descartado. O gateway não muda de roteamento: o catch-all `/api/weather/*` já encaminha.

**D2 — Tiles por proxy no nginx (não pelo gateway nem pela weather-api).**
Contexto: uma tela de mapa carrega dezenas de tiles por movimento. Alternativas: (a) rota no gateway: cada tile contaria no limite global de 500/min e um 429 dispararia o bloqueio de 1 h do frontend, além de passar binário pelo Node com heap de 64 MB; (b) weather-api: mesmo problema, mais a JVM; (c) `location` no nginx com `proxy_pass` para `tile.openweathermap.org`, chave adicionada no servidor, `proxy_cache` e `limit_req`. Escolha: (c). Consequências: custo de memória praticamente zero (cache em disco), fora do rate limit da aplicação, e o 429 de tiles não aciona o modal (o Leaflet só falha o tile). Implementação:
- `location ~ ^/tiles/owm/(precipitation_new|wind_new|temp_new|pressure_new)/(1?[0-9])/(\d+)/(\d+)\.png$` → `proxy_pass https://tile.openweathermap.org/map/$1/$2/$3/$4.png?appid=${OPENWEATHER_API_KEY};` com `proxy_ssl_server_name on`, `proxy_set_header Host tile.openweathermap.org`, `resolver` explícito. A query string do cliente é descartada porque a URL de destino é montada só com as capturas.
- `location /tiles/ { return 404; }` para o resto.
- `proxy_cache_path /var/cache/nginx/tiles levels=1:2 keys_zone=owm_tiles:10m max_size=200m inactive=24h use_temp_path=off;` `proxy_cache_valid 200 1h;` `proxy_cache_use_stale error timeout http_500 http_502 http_503 http_504;` `proxy_cache_key $uri` (sem a chave).
- `limit_req_zone $binary_remote_addr zone=tiles:10m rate=20r/s;` `limit_req zone=tiles burst=120 nodelay;` mais teto global `limit_req_zone $server_name zone=tiles_global:1m rate=50r/s;` `limit_req zone=tiles_global burst=200 nodelay;` `limit_req_status 429;`. `proxy_cache_lock on` e `proxy_cache_use_stale ... updating http_429` para não buscar o mesmo tile em paralelo e servir cópia vencida quando a cota estourar.
- `x`/`y` limitados a 6 dígitos sem zero à esquerda; `proxy_cache_valid 400 404 1m`.
- `error_log ... crit` na location: troca consciente — falhas de tiles e logs de `limit_req` ficam invisíveis para que a URL com a chave nunca vá para o log.
- As camadas do mapa exigem o nginx (`make dev`); o `npm run dev` puro não tem o proxy de tiles.
- `access_log` da location sem a URL de upstream (o formato `json_combined` registra `$request_uri` do cliente, que não tem a chave; `upstream_addr` só tem o IP).

**D3 — Chave no nginx em tempo de execução via envsubst.**
Contexto: o entrypoint já renderiza o template com `envsubst '${DOMAIN}'`. Escolha: whitelist passa a `'${DOMAIN} ${OPENWEATHER_API_KEY}'`, e o compose passa `OPENWEATHER_API_KEY` em `environment:` do nginx. Remover o build arg `NEXT_PUBLIC_OPENWEATHER_API_KEY` do compose, do `nginx/Dockerfile` e do `frontend/Dockerfile`. Consequências: a chave fica só no `nginx.conf` renderizado dentro do container (servidor) e some de `docker history`. Revisado após a revisão de código: sem `OPENWEATHER_API_KEY`, o entrypoint registra aviso e renderiza a location de tiles respondendo 503, em vez de derrubar o nginx (com `restart: unless-stopped`, falhar derrubaria o site inteiro por causa de uma função secundária).

**D4 — Cache em memória limitado na weather-api, sem dependência nova.**
Contexto: a cota de cerca de 60 chamadas/min agora é de todos. Alternativas: Caffeine (dependência nova); Spring Cache + `ConcurrentMapCache` (sem TTL nem limite); mapa próprio. Escolha: um `TtlCache<K,V>` pequeno no domínio (LinkedHashMap com ordem de acesso, `removeEldestEntry` acima de N, timestamp por entrada, acesso sincronizado), usado pelos três use cases: coordenadas 10 min/500 entradas (chave = lat/lon arredondados a 2 casas, ~1 km); geocoding direto 24 h/1000 entradas (chave = termo normalizado); reverso 24 h/1000 entradas. Consequências: memória de poucos KB a dezenas de KB, dentro do heap de 128 MB; o cache se perde a cada deploy (aceitável). Não vale a regra de três para extrair do `GetWindFieldService`, que fica como está.

**D5 — Clima por coordenadas não é persistido.**
Contexto: `GetCurrentWeatherService` grava a leitura com id `{city-slug}-{hora}`; um clique no oceano devolve `name` vazio e geraria um slug vazio. Escolha: o use case de coordenadas não chama o repositório. Consequências: o histórico e o calendário continuam só com cidades buscadas por nome; não há risco de id inválido.

**D6 — Limite de 60/min por IP no gateway para as rotas novas.**
Contexto: o limite pesado (300/min) é cinco vezes a cota do provedor. Escolha: `QUOTA_RATE_LIMIT` (60/min, mesmo `errorResponseBuilder`) em `/api/weather/current/by-coords`, `/api/weather/geocode` e `/api/weather/geocode/reverse`, registrado antes do catch-all. Consequências: o autocomplete com debounce de 350 ms fica bem abaixo; com o cache de 24 h, o consumo real da cota cai bastante. Um 429 aqui aciona o bloqueio de 1 h do frontend (comportamento já especificado em `rate-limiting`).

**D8 — 429 do gateway bloqueia; 429 do provedor não.**
Contexto: com a cota da OpenWeather compartilhada, um pico de visitantes gera 429 do provedor, repassado pela weather-api. Tratar como abuso bloquearia visitantes inocentes por 1 h. Escolha: o interceptor dos clientes só emite `rate-limit`/`RateLimitError` quando o corpo tem `retryAfterMs` (formato exclusivo do rate limit do gateway) ou é o 500 legado com "Muitas requisições"; o 429 do provedor vira erro comum, exibido como falha temporária. Consequências: o bloqueio de 1 h volta a significar "você excedeu o limite".

**D9 — Busca aceita letras Unicode.**
Contexto: o `CITY_PATTERN` (Latin-1) rejeitava Łódź, İstanbul etc., que a chamada direta aceitava. Escolha: padrão próprio para `q` do geocoding com `\p{L}\p{M}`, dígitos, espaço e `,.'-`, validado após o `trim()`; os outros endpoints mantêm o `CITY_PATTERN`. Consequências: sem regressão de busca; símbolos continuam bloqueados.

**D7 — Verificação de bundle e rotação da chave.**
Contexto: a chave atual já foi servida publicamente e pode estar em caches e crawlers. Escolha: um passo no `nginx/Dockerfile`, depois do `next build`, que falha o build se encontrar o padrão de chave da OpenWeather (32 hex) em `out/` acompanhado de `appid=`, mais uma verificação manual com a chave real após o deploy. Depois do deploy, o usuário gera uma chave nova na OpenWeather, atualiza o `.env` da VM, reconstrói nginx e weather-api e revoga a antiga. Consequências: a rotação é ação do usuário (agentes não rotacionam credenciais).

Impacto na VM: nenhum container novo; cache de tiles em disco (até 200 MB); memória adicional desprezível no nginx (zonas de 10 MB compartilhadas) e na weather-api (caches de D4).

## Riscos e testes

| Risco | Cat. | P×I | Nota | Mitigação |
|---|---|---|---|---|
| Chave continuar no bundle ou em alguma URL do browser | SEC | 2×3 | 6 | build falha com padrão de chave (D7); grep pós-deploy; teste do client sem `appid` |
| Cota da OpenWeather esgotada por todos os visitantes | OPS | 2×3 | 6 | caches (D4), limite de 60/min (D6), cache de tiles (D2) |
| Tiles abrindo um proxy aberto (camada/caminho arbitrário) | SEC | 1×3 | 3 | regex com whitelist e capturas numéricas; 404 no resto |
| Leitura por coordenadas gravando id inválido | DATA | 1×2 | 2 | não persistir (D5); teste do service com repositório verificando zero interações |
| `envsubst` apagar variáveis do nginx | OPS | 1×3 | 3 | whitelist explícita; `nginx -t` no entrypoint |

| Cenário | Nível | Prioridade |
|---|---|---|
| geocode: validação de `q`, dedup, lista vazia, cache por termo normalizado, erro 429 | unit (service) + controller validation | P0 |
| reverse: validação de lat/lon, oceano → `[]`, cache por coordenada arredondada | unit + controller | P1 |
| by-coords: sem persistência, cache 10 min, validação | unit + controller | P0 |
| `TtlCache`: expiração (relógio injetado), limite de tamanho | unit | P1 |
| gateway: rotas novas com limite de 60/min, OPTIONS livre | Jest (`fastify.inject`) | P1 |
| frontend client: `geocode`, `reverseGeocode`, `getCurrentByCoords` chamam `/api/weather/*` sem `appid` | Vitest | P0 |
| nginx: whitelist de camada, query descartada, 404 fora do padrão, `nginx -t` | manual com `curl` no container | P0 |
| bundle sem chave | build (Dockerfile) + grep pós-deploy | P0 |

## Migration Plan

1. Deploy da weather-api e do gateway (endpoints novos, ainda não usados).
2. Deploy do nginx (proxy de tiles + frontend novo + sem build arg).
3. Verificar o mapa, a busca e o grep do bundle em produção.
4. Rotacionar a chave (usuário) e reconstruir weather-api e nginx.

Rollback: voltar a imagem anterior do nginx (o frontend antigo ainda funciona com a chave antiga até a rotação). Por isso a rotação vem por último.

## Open Questions

- O limite de 60/min por IP para geocoding/coordenadas está bom, ou prefere algo mais conservador?
- O cache de tiles de até 200 MB no disco do container (perdido a cada rebuild) basta, ou prefere um volume nomeado para mantê-lo entre deploys?
