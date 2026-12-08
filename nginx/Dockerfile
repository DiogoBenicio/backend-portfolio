# ─── Stage 1: Build Next.js estático ─────────────────────────
# ─── Stage 1: Build Next.js estático ─────────────────────────
FROM node:26-alpine AS frontend-builder
WORKDIR /app

ARG NEXT_PUBLIC_WEATHER_API_URL=/api/weather
ARG NEXT_PUBLIC_NPS_API_URL=/api/nps
ENV NEXT_PUBLIC_WEATHER_API_URL=$NEXT_PUBLIC_WEATHER_API_URL
ENV NEXT_PUBLIC_NPS_API_URL=$NEXT_PUBLIC_NPS_API_URL
ENV NEXT_TELEMETRY_DISABLED=1

COPY frontend/package*.json ./
RUN npm install --prefer-offline || npm install

COPY frontend/ .
RUN npm run build

# Falha o build se alguma chave OpenWeather (appid=32 hex) vazar para o bundle
RUN test -d out && ! grep -rEq 'appid=[0-9a-f]{32}' out/ || { echo 'ERRO: out/ ausente ou appid OpenWeather encontrado em out/' >&2; exit 1; }

# ─── Stage 2: nginx servindo arquivos estáticos ───────────────
FROM nginx:1.29-alpine

# envsubst (pacote gettext) — usado pelo entrypoint para renderizar ${DOMAIN}
RUN apk upgrade --no-cache && apk add --no-cache gettext

RUN rm /etc/nginx/conf.d/default.conf

COPY nginx/nginx.dev.conf nginx/nginx.prod.conf nginx/security-headers.conf /etc/nginx/
COPY nginx/docker-entrypoint.sh /etc/nginx/docker-entrypoint.sh
RUN chmod +x /etc/nginx/docker-entrypoint.sh

# O entrypoint renderiza ${DOMAIN} desta template para /etc/nginx/nginx.conf
ARG NGINX_CONF=nginx.dev.conf
RUN rm -f /etc/nginx/nginx.conf && \
    ln -s /etc/nginx/${NGINX_CONF} /etc/nginx/nginx.conf.template

COPY --from=frontend-builder /app/out /var/www/frontend

EXPOSE 80 443

ENTRYPOINT ["/etc/nginx/docker-entrypoint.sh"]
