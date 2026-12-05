---
name: nginx-config
description: Nginx do portfólio — configs dev/prod, template/envsubst, TLS e renovação, CSP/headers, timeouts. Use ao mexer em nginx/.
---

# Nginx

- `nginx.dev.conf` (HTTP) e `nginx.prod.conf` (HTTPS + redirect 80→443 + HSTS), escolhidos por `NGINX_CONF`. O entrypoint renderiza com `envsubst '${DOMAIN}'` (whitelist obrigatória) e roda `nginx -t`.
- `/api/*` → `gateway-api:4000`; `/*` → `/var/www/frontend` (static export embutido na imagem). Tiles OWM via `/tiles/owm/*` com a chave injetada em runtime.
- TLS: certbot `renew` a cada 12 h (webroot `/var/www/certbot`); nginx recarrega a cada 6 h. `make cert-init` na 1ª emissão; `scripts/renew-cert.sh` é fallback manual.
- Headers/CSP em `nginx/security-headers.conf`, incluídos em todo `location` com `add_header` próprio. Domínio externo novo no frontend → `connect-src`/`img-src`.
- Timeouts: `/api/` connect 5 s, read 30 s > gateway→upstream 15 s > clientes axios 8–10 s. Mudou um, revise a cadeia. `client_max_body_size 2m`.
- Antes de declarar pronto: `docker compose exec nginx nginx -t`. Local no WSL: teste por dentro (`docker exec portfolio-nginx wget -qO- http://127.0.0.1/...`), pois `localhost:80` não chega ao nginx.
