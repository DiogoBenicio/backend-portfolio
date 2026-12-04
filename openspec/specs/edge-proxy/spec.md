# edge-proxy Specification

## Purpose
Definir o Nginx como único ponto de entrada público: TLS com Let's Encrypt renovado sem intervenção, redirecionamento HTTPS, cabeçalhos de segurança, cache de estáticos e proxy de `/api/*` para o gateway.

## Requirements

### Requirement: Único entry point
Somente o Nginx SHALL publicar portas na interface pública (80 e 443). `/api/*` SHALL ser encaminhado ao gateway (`gateway-api:4000`, keepalive, connect 5 s, send/read 30 s) com `X-Real-IP`, `X-Forwarded-For` e `X-Forwarded-Proto`; o restante SHALL ser servido dos arquivos estáticos do frontend. O corpo das requisições SHALL ter no máximo 2 MB.

#### Scenario: Porta interna
- **WHEN** alguém tenta acessar `<ip-público>:8080` ou `:3001`
- **THEN** a conexão não é aceita

### Requirement: HTTPS em produção
Em produção (`nginx.prod.conf`), a porta 80 SHALL servir somente o desafio ACME (`/.well-known/acme-challenge/`) e redirecionar todo o resto para HTTPS com 301. O HTTPS SHALL aceitar apenas TLS 1.2 e 1.3, enviar HSTS de 1 ano com subdomínios e ocultar a versão do Nginx. O domínio SHALL vir da variável `DOMAIN`, renderizada no template com whitelist (`envsubst '${DOMAIN}'`), e o container SHALL falhar ao iniciar se a configuração for inválida.

#### Scenario: Acesso HTTP
- **WHEN** o usuário abre `http://<domínio>/dashboard`
- **THEN** recebe 301 para `https://<domínio>/dashboard`

#### Scenario: DOMAIN vazio
- **WHEN** o container sobe em prod sem `DOMAIN`
- **THEN** `nginx -t` falha e o container não inicia

### Requirement: Renovação automática do certificado
O certbot SHALL tentar `certbot renew` (webroot) a cada 12 horas e o Nginx SHALL recarregar a configuração a cada 6 horas, de modo que um certificado renovado entre em uso sem ação manual. `scripts/renew-cert.sh` SHALL existir como alternativa manual.

#### Scenario: Certificado renovado
- **WHEN** o certbot renova o certificado
- **THEN** em até 6 horas o Nginx passa a servir o certificado novo sem reinício

### Requirement: Cabeçalhos de segurança
Toda resposta HTTPS SHALL incluir `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` sem geolocalização e microfone, e uma `Content-Security-Policy` com `default-src 'self'`, `frame-ancestors 'none'` e `connect-src` restrito aos domínios de terceiros usados pelo frontend.

#### Scenario: Recurso estático com cabeçalho próprio
- **WHEN** o browser baixa um arquivo de `/_next/static/`
- **THEN** a resposta traz os cabeçalhos de segurança junto do `Cache-Control` de longa duração

### Requirement: Cache de estáticos
Arquivos em `/_next/static/` SHALL ter cache de 1 ano `public, immutable`; imagens e fontes da pasta pública SHALL ter cache de 1 dia sem `immutable`.

#### Scenario: Asset com hash
- **WHEN** o browser pede um JS de `/_next/static/`
- **THEN** a resposta traz `Cache-Control: public, immutable` e expiração de 1 ano

### Requirement: Health do Nginx
`GET /nginx-health` SHALL responder 200 `{"status":"ok","service":"nginx"}` sem gerar log de acesso.

#### Scenario: Healthcheck do compose
- **WHEN** o Docker executa o healthcheck do nginx
- **THEN** recebe HTTP 200
