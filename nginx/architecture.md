# Nginx — Arquitetura

## Função

Reverse proxy de entrada — único ponto de acesso externo do ecossistema. Recebe todo o tráfego nas portas 80/443 e distribui para os serviços internos via rede Docker.

## Stack
- **Nginx 1.27-alpine**
- Portas expostas: **80** (HTTP → redirect) e **443** (HTTPS em produção)
- Certificados TLS via **Let's Encrypt** (certbot, renovação automática)

## Roteamento

| Prefixo | Destino interno | Descrição |
|---|---|---|
| `/api/*` | `gateway-api:4000` | Todas as chamadas de API |
| `/*` | Frontend (static files) | Aplicação Next.js (export estático) |

## Configurações

- **Dev** (`nginx.dev.conf`): HTTP puro, porta 80, arquivos estáticos do build Next.js
- **Prod** (`nginx.prod.conf`): HTTPS com TLS 1.2/1.3, redirect 80→443, CSP headers

## Por que Nginx à frente dos serviços?

- Centraliza o ponto de entrada (1 porta exposta externamente)
- TLS/HTTPS sem alterar os serviços internos
- Headers de proxy (`X-Forwarded-For`) repassados corretamente ao Gateway para rate limit por IP real
- Serve o frontend como export estático (sem Node.js em produção)
- Content Security Policy centralizada

## Rede Docker

Todos os serviços compartilham a rede interna `portfolio-network`. O Nginx é o único container com portas mapeadas para o host.

## Proxy de tiles OpenWeather (`/tiles/owm/`)

As camadas meteorológicas do mapa são servidas pelo próprio nginx, que adiciona a chave da OpenWeather no servidor (variável de ambiente `OPENWEATHER_API_KEY` renderizada pelo `envsubst` do entrypoint; nunca build arg).

- **Whitelist:** só `GET /tiles/owm/{precipitation_new|wind_new|temp_new|pressure_new}/{z 0-19}/{x}/{y}.png` (x/y inteiros de até 6 dígitos, sem zero à esquerda). Qualquer outro caminho em `/tiles/` responde 404 sem chamar o provedor. A query string do cliente é descartada (a URL de destino usa só as capturas do regex).
- **Cache:** `proxy_cache` em disco (`owm_tiles`, até 200 MB, 200 por 1 h, 400/404 por 1 min, chave `$uri` sem a chave). `proxy_cache_lock on` junta buscas simultâneas do mesmo tile e `proxy_cache_use_stale ... updating http_429 ...` serve a cópia vencida quando o provedor falha ou a cota estoura.
- **Limites:** por IP (`tiles`, 20 r/s, burst 120) e global (`tiles_global`, 50 r/s, burst 200, soma de todos os IPs); acima de qualquer um, 429. Esse tráfego não passa pelo gateway nem aciona o bloqueio de 1 h do frontend.
- **`error_log ... crit` na location:** troca consciente. Erros de upstream registram a URL com `?appid=<chave>` no nível `error`; por isso falhas de tiles e os logs de `limit_req` ficam invisíveis, para que a chave nunca vá para o log.
- **Sem chave:** o entrypoint registra um aviso e o nginx sobe normalmente; apenas `/tiles/owm/*` responde 503 (`if ($owm_key = "") { return 503; }` antes do `proxy_pass`, então nunca sai `?appid=` vazio). O resto do site segue no ar.
- **Desenvolvimento:** as camadas do mapa exigem o nginx (`make dev`); o `npm run dev` puro não tem o proxy de tiles.
