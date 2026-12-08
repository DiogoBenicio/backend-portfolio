# admin-auth Specification

## Purpose

Protege as operações administrativas do portfólio (remoção e carga de dados) atrás de um login único de administrador no gateway-api, com access token JWT de vida curta, refresh token em cookie HttpOnly com rotação e detecção de reuso, e falha fechada (503) quando a configuração de autenticação está ausente ou fraca. As páginas públicas continuam somente leitura.

## Requirements

### Requirement: Credenciais do administrador por ambiente
O gateway SHALL ler `ADMIN_USERNAME`, `ADMIN_PASSWORD_HASH` (bcrypt) e `JWT_SECRET` (mínimo 32 caracteres) do ambiente. Sem alguma delas, ou com segredo curto, as rotas de autenticação e as protegidas SHALL responder 503 em pt-BR e o restante do gateway SHALL continuar funcionando.

#### Scenario: Gateway sem credenciais
- **WHEN** o gateway sobe sem `ADMIN_PASSWORD_HASH`
- **THEN** `POST /api/auth/login` responde 503 `Autenticação não configurada` e `GET /api/nps/summary` responde normalmente

#### Scenario: Segredo curto
- **WHEN** `JWT_SECRET` tem menos de 32 caracteres
- **THEN** o login responde 503 e nenhum token é emitido

### Requirement: Login
`POST /api/auth/login` com `{ username, password }` válidos SHALL responder 200 com `{ accessToken, expiresIn }` (JWT HS256, 15 min) e definir o cookie `refresh_token` com `HttpOnly; Secure; SameSite=Strict; Path=/api/auth; Max-Age=604800`. A resposta SHALL ter `Cache-Control: no-store`.

#### Scenario: Login válido
- **WHEN** o administrador envia usuário e senha corretos
- **THEN** a resposta é 200 com `accessToken` no corpo e o cookie de refresh com os cinco atributos

#### Scenario: Corpo sem senha
- **WHEN** o corpo não traz `password`
- **THEN** a resposta é 422 no envelope de erro

### Requirement: Falha de login sem enumeração
Usuário inexistente e senha errada SHALL produzir a mesma resposta: 401 `{ status: 401, error: "Unauthorized", message: "Usuário ou senha inválidos" }`, sem cookie, e com custo de verificação equivalente.

#### Scenario: Senha errada
- **WHEN** o usuário existe e a senha está errada
- **THEN** a resposta é a mesma de um usuário inexistente, com o mesmo corpo

### Requirement: Rotas protegidas
O gateway SHALL exigir `Authorization: Bearer <accessToken>` em `DELETE /api/nps/responses/:id`, `POST /api/weather/refresh`, `POST /api/weather/populate` e em qualquer outra requisição `POST`, `PUT`, `PATCH` ou `DELETE` a `/api/weather/*` e `/api/nps/*`, exceto `POST /api/nps/responses`. Requisições `GET`, `HEAD` e `OPTIONS` SHALL permanecer públicas.

#### Scenario: Remoção sem token
- **WHEN** um cliente chama `DELETE /api/nps/responses/:id` sem cabeçalho `Authorization`
- **THEN** a resposta é 401 e a nps-api não é chamada

#### Scenario: Avaliação anônima continua aberta
- **WHEN** um visitante sem token envia `POST /api/nps/responses` válido
- **THEN** a avaliação é aceita como hoje

#### Scenario: Escrita não prevista
- **WHEN** um cliente anônimo chama `PUT /api/weather/sensors`
- **THEN** a resposta é 401

### Requirement: Validação do access token
Token ausente ou expirado SHALL resultar em 401; token com assinatura inválida, malformado, de outro algoritmo ou com claims incorretos SHALL resultar em 403. Token válido SHALL liberar a rota, e o gateway SHALL NÃO repassar `Authorization` nem cookies ao upstream.

#### Scenario: Token expirado
- **WHEN** o cliente envia um access token com mais de 15 minutos
- **THEN** a resposta é 401 `Sessão expirada`

#### Scenario: Assinatura adulterada
- **WHEN** o cliente envia um token com a assinatura alterada
- **THEN** a resposta é 403 `Token inválido`

#### Scenario: Algoritmo none
- **WHEN** o cliente envia um token com `alg: none`
- **THEN** a resposta é 403

### Requirement: Refresh com rotação
`POST /api/auth/refresh` com um refresh token válido SHALL responder 200 com novo access token e um novo cookie de refresh, e SHALL invalidar o token usado. Cookie ausente, desconhecido ou expirado SHALL resultar em 401 e limpeza do cookie.

#### Scenario: Rotação
- **WHEN** o cliente chama `/api/auth/refresh` com o cookie atual
- **THEN** recebe um cookie diferente e o anterior deixa de funcionar

#### Scenario: Cookie ausente
- **WHEN** `/api/auth/refresh` é chamado sem cookie
- **THEN** a resposta é 401

### Requirement: Detecção de reuso
Reapresentar um refresh token já rotacionado SHALL ser tratado como roubo: o gateway SHALL revogar toda a família de tokens daquele login, responder 401 e registrar o evento em log sem o valor do token.

#### Scenario: Token antigo reutilizado
- **WHEN** um token já rotacionado é enviado a `/api/auth/refresh`
- **THEN** a resposta é 401 e o token mais novo da mesma família também deixa de funcionar

### Requirement: Logout
`POST /api/auth/logout` SHALL revogar a família do refresh token do cookie, expirar o cookie e responder 204, inclusive quando o cookie estiver ausente ou já inválido.

#### Scenario: Logout e refresh
- **WHEN** o administrador faz logout e depois chama `/api/auth/refresh` com o cookie antigo
- **THEN** o refresh responde 401

### Requirement: Estado de revogação em memória
O estado dos refresh tokens SHALL ficar na memória do gateway, guardando somente o hash SHA-256 do token, com expiração e limite de famílias simultâneas. Ao reiniciar o gateway, as sessões de refresh SHALL ser perdidas e o administrador SHALL precisar fazer login de novo.

#### Scenario: Reinício do gateway
- **WHEN** o gateway reinicia e o navegador envia o refresh token antigo
- **THEN** a resposta é 401 e o frontend volta à tela de login

#### Scenario: Nenhum token em claro
- **WHEN** o estado de revogação é inspecionado em teste
- **THEN** ele contém apenas hashes, nunca o valor do cookie
