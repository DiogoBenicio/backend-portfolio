#!/bin/sh
set -e

# Renderiza o config substituindo APENAS ${DOMAIN} e ${OPENWEATHER_API_KEY}.
# A whitelist '${DOMAIN} ${OPENWEATHER_API_KEY}' é CRÍTICA: sem ela o envsubst apagaria
# as variáveis de runtime do nginx ($host, $uri, $remote_addr, etc).
# Sem a chave o nginx sobe mesmo assim: só /tiles/owm/* responde 503 (ver nginx.*.conf).
if [ -z "${OPENWEATHER_API_KEY}" ]; then
  echo "AVISO: OPENWEATHER_API_KEY vazia ou ausente. O site sobe normalmente, mas /tiles/owm/* responde 503 (camadas do mapa indisponíveis)." >&2
fi

envsubst '${DOMAIN} ${OPENWEATHER_API_KEY}' < /etc/nginx/nginx.conf.template > /etc/nginx/nginx.conf

# Falha rápido se o config ficou inválido (ex.: DOMAIN vazio em prod).
nginx -t

# Loop de reload em background: aplica certs renovados a cada 6h.
# Elimina a necessidade de reload manual após a renovação do certbot.
( while :; do sleep 21600 & wait $!; nginx -s reload; done ) &

exec nginx -g 'daemon off;'
