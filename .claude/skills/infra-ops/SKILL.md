---
name: infra-ops
description: Docker Compose do portfólio — fluxo de rede, rebuild, make, limites de memória da VM e variáveis. Use ao mexer em docker-compose.yml, Makefile, .env ou diagnosticar containers.
---

# Infra e operação

## Fluxo

```
Browser → Nginx :80/:443 ─┬─ /api/*  → gateway-api:4000 ─┬─ /api/weather/* → weather-api:8080 → OpenWeather / Open-Meteo
                          │                              ├─ /api/nps/*     → nps-api:3001
                          │                              └─ /api/metrics, /api/inmet-alerts (local)
                          └─ /*      → /var/www/frontend (static export embutido na imagem nginx)
weather-api, nps-api → postgres:5432 (bancos weather_db e nps_db, usuário nps_user)
```

Só o nginx publica portas (80/443). O gateway expõe `127.0.0.1:4000` apenas no host. Rede `portfolio-network` (bridge); comunicação pelo nome do serviço.

## Docker (regra crítica: sempre rebuild)

```bash
make dev                                   # NGINX_CONF=nginx.dev.conf docker compose up --build -d
docker compose up --build -d <serviço>     # nginx | gateway-api | nps-api | weather-api | postgres
docker compose logs -f <serviço>; docker compose ps
make prod                                  # NGINX_CONF=nginx.prod.conf, profile prod (certbot)
make cert-init                             # 1ª emissão do certificado (webroot)
```

Nunca `restart` para aplicar código. Frontend mudou → rebuild do `nginx`. Seeds `seed` e `seed-nps` são idempotentes e rodam a cada subida. `docker compose down -v` apaga o banco: só com pedido explícito.

## Limites (VM OCI Always Free: 1 OCPU, 1 GB RAM)

postgres 256m (`max_connections=30`) · weather-api 420m (`-Xmx128m`, SerialGC) · nps-api 128m · gateway 96m. Serviço novo ou dependência pesada exige rever a soma; build Java em VM pequena precisa de swap ativo.

## Nginx

Detalhes (TLS, CSP, timeouts): `nginx-config`.

## Variáveis (`.env` na raiz, nunca commitado)

`OPENWEATHER_API_KEY`, `POSTGRES_PASSWORD`, `NGINX_CONF`, `DOMAIN` (prod), `CERTBOT_EMAIL` (cert-init). `CORS_ORIGINS` está fixo no compose do gateway.

## Produção

Deploy: `prod-deploy` (só com pedido). Terraform: `terraform-oci`. Release: `release-versioning`.
