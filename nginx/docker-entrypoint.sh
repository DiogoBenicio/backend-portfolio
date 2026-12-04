#!/bin/sh
set -e

# Renderiza o config substituindo APENAS ${DOMAIN} e ${OPENWEATHER_API_KEY}.
# A whitelist '${DOMAIN} ${OPENWEATHER_API_KEY}' é CRÍTICA: sem ela o envsubst apagaria
# as variáveis de runtime do nginx ($host, $uri, $remote_addr, etc).
if [ -z "${OPENWEATHER_API_KEY}" ]; then
  echo "ERRO: OPENWEATHER_API_KEY vazia ou ausente. Defina no .env (usada nos tiles /tiles/owm/)." >&2
  exit 1
fi

envsubst '${DOMAIN} ${OPENWEATHER_API_KEY}' < /etc/nginx/nginx.conf.template > /etc/nginx/nginx.conf

# Falha rápido se o config ficou inválido (ex.: DOMAIN vazio em prod).
nginx -t

# Loop de reload em background: aplica certs renovados a cada 6h.
# Elimina a necessidade de reload manual após a renovação do certbot.
( while :; do sleep 21600 & wait $!; nginx -s reload; done ) &

exec nginx -g 'daemon off;'
