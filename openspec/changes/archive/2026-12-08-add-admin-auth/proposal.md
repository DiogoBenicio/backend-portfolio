## Why

O README diz que o gateway está "preparado para JWT", mas hoje nenhuma rota exige credencial. Qualquer visitante pode apagar avaliações NPS (`DELETE /api/nps/responses/:id`), forçar consultas à OpenWeather (`POST /api/weather/refresh`) e disparar cargas ao Open-Meteo e ao banco (`POST /api/weather/populate`). O gateway também encaminha `PUT` e `PATCH` para qualquer caminho de `/api/weather/*` e `/api/nps/*`. É um risco conhecido (spec `nps-feedback`) e um gasto de cota do provedor que qualquer script consegue provocar.

## What Changes

- Autenticação de um único administrador no **gateway** (ponto único de decisão; weather-api e nps-api continuam sem validar token e sem exposição externa). Credenciais por env: `ADMIN_USERNAME`, `ADMIN_PASSWORD_HASH` (bcrypt) e `JWT_SECRET`.
- `POST /api/auth/login`: devolve access token JWT (HS256, 15 min) no corpo e define o refresh token em cookie `HttpOnly; Secure; SameSite=Strict; Path=/api/auth` (7 dias).
- `POST /api/auth/refresh` com rotação a cada uso e detecção de reuso (a família inteira é revogada); `POST /api/auth/logout` revoga a família. Estado de revogação em memória do gateway (instância única).
- Rate limit estrito no login (5 por minuto por IP) e erro genérico que não revela se foi usuário ou senha.
- **Rotas protegidas** (401 sem token ou expirado, 403 se inválido): `DELETE /api/nps/responses/:id`, `POST /api/weather/refresh`, `POST /api/weather/populate` e, por padrão negado, qualquer outro método de escrita (`POST`, `PUT`, `PATCH`, `DELETE`) em `/api/weather/*` e `/api/nps/*`. Continuam públicas: todos os `GET`, `POST /api/nps/responses` (a avaliação é o objetivo da página) e as rotas `/api/auth/*`.
- Frontend: página `/admin` (login, remover avaliação, atualizar clima e popular data). O token de acesso fica só em memória, com refresh silencioso; nada em `localStorage`. Os botões de remover avaliação e de popular data saem das páginas públicas.
- O 429 do login não pode acionar o bloqueio global de 1 h do frontend.
- Remove o requisito "Sem autenticação ativa" da spec `api-gateway`.

## Capabilities

### New Capabilities
- `admin-auth`: login, refresh com rotação, logout, validação de token, rotas protegidas e credenciais por ambiente.

### Modified Capabilities
- `api-gateway`: remove "Sem autenticação ativa"; CORS passa a aceitar o cabeçalho `Authorization`.
- `nps-feedback`: remoção de avaliação exige token de administrador.
- `weather-current-forecast`: atualização forçada exige token de administrador.
- `weather-history`: carga de uma data exige token de administrador.
- `rate-limiting`: limite estrito de login; o 429 de `/api/auth/*` não aciona o bloqueio de 1 h.
- `error-contract`: erros 401 e 403 de autenticação no envelope padrão.
- `frontend-dashboard`: área `/admin` e token só em memória.

## Impact

- gateway-api: novas rotas e hook de autorização em `src/routes`, `src/middleware` e `src/config/env.ts`; dependências `jose` (JWT), `bcryptjs` e `@fastify/cookie`; variáveis novas no `docker-compose.yml` e no `.env.example` (o `JWT_SECRET` de exemplo já existe, mas ninguém o lê).
- frontend: `src/app/admin`, cliente axios próprio para admin, hooks de sessão; remoção dos botões de remover e popular das páginas públicas.
- nginx: nenhuma mudança esperada (`/api/` já repassa `Set-Cookie` e `Authorization`; a CSP `connect-src 'self'` cobre o fluxo); `/admin` é servido como `admin.html` pelo `try_files` existente.
- weather-api e nps-api: nenhuma mudança de código.
- Memória: sem container novo; o gateway segue em 96 MB (estado de revogação é uma `Map` pequena).
- Operação: gerar o hash (`ADMIN_PASSWORD_HASH`) e o `JWT_SECRET` e colocar no `.env` da VM; cifrões do hash precisam de `$$` no compose. Sem as variáveis, as rotas de admin respondem 503 e o resto do site funciona.
- Depende de: nada. A change `add-e2e-tests` tem uma tarefa condicional para o fluxo admin.
