# De onde vem o frontend estático:
#   build    (padrão, uso local) compila o Next.js aqui dentro;
#   prebuilt (deploy na OCI) copia .frontend-dist/, compilado pelo CI. A VM tem 1/8 de OCPU e
#            o build do Next.js lá passava de 30 min (2026-12-09).
# O BuildKit só executa o estágio escolhido.
ARG FRONTEND_SOURCE=build

# ─── Stage 1a: Build Next.js estático ────────────────────────
FROM node:20-alpine AS frontend-build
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

# ─── Stage 1b: frontend já compilado pelo CI ─────────────────
FROM scratch AS frontend-prebuilt
COPY .frontend-dist/ /app/out/

FROM frontend-${FRONTEND_SOURCE} AS frontend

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

COPY --from=frontend /app/out /var/www/frontend

# Vale para as duas origens: falha se o export estiver vazio ou se alguma chave
# OpenWeather (appid=32 hex) vazar para o bundle.
RUN test -f /var/www/frontend/index.html && ! grep -rEq 'appid=[0-9a-f]{32}' /var/www/frontend/ \
    || { echo 'ERRO: frontend ausente ou appid OpenWeather encontrado no bundle' >&2; exit 1; }

EXPOSE 80 443

ENTRYPOINT ["/etc/nginx/docker-entrypoint.sh"]
