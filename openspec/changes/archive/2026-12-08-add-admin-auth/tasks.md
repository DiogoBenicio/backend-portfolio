## 1. Testes de aceite, red (agente: test-engineer)

- [x] 1.1 Jest no gateway: `isProtected(method, path)` cobrindo a tabela do design (DELETE e refresh e populate protegidos; `POST /api/nps/responses`, todos os GET e `/api/auth/*` públicos; `PUT /api/weather/sensors` protegido); verificar com `npm test -- authRoutes` em `gateway-api` falhando por módulo ausente
- [x] 1.2 Jest no gateway: login (válido, senha errada e usuário inexistente com corpo idêntico, corpo sem `password` 422, config ausente 503, segredo curto 503, cookie com os cinco atributos, `no-store`); verificar com `npm test -- login`
- [x] 1.3 Jest no gateway: validação de token (sem token 401, expirado 401, assinatura adulterada 403, `alg: none` 403, `iss` errado 403, válido repassa ao upstream sem `Authorization`); usar relógio falso; verificar com `npm test -- tokenGuard`
- [x] 1.4 Jest no gateway: refresh (rotação, cookie anterior inválido, cookie ausente 401, reuso revoga a família, expiração de 7 dias, logout 204 idempotente, limite de famílias, estado só com hashes); verificar com `npm test -- refresh`
- [x] 1.5 Jest no gateway: rate limit (6º login no minuto 429 com `retryAfterMs`, OPTIONS não conta, limite de refresh e logout); verificar com `npm test -- authRateLimit`
- [x] 1.6 Vitest no frontend: cliente admin (Bearer anexado, um único refresh para dois 401 simultâneos, falha do refresh volta ao login, 429 de `/api/auth/login` não emite `rate-limit` nem grava `rl-blocked-until`, token ausente de `localStorage` e `sessionStorage`); verificar com `npm test -- adminClient`

## 2. Gateway (agente: backend)

- [x] 2.1 Adicionar `jose`, `bcryptjs` e `@fastify/cookie`; ler `ADMIN_USERNAME`, `ADMIN_PASSWORD_HASH` e `JWT_SECRET` em `src/config/env.ts` com validação (mínimo de 32 caracteres) sem abortar o startup; verificar com `npm run build` e o teste 1.2 de configuração ausente
- [x] 2.2 Implementar `isProtected(method, path)` e o hook `onRequest` de autorização (401, 403, 503 no envelope do `error-contract`); verificar com os testes 1.1 e 1.3 verdes
- [x] 2.3 Implementar o serviço de tokens (access HS256 com `jose`, refresh opaco, `Map` de famílias com hash SHA-256, rotação, reuso, varredura, limite de famílias); verificar com o teste 1.4 verde
- [x] 2.4 Implementar `POST /api/auth/login`, `/refresh` e `/logout` com cookie, `no-store`, comparação em tempo constante e rate limit por rota; verificar com os testes 1.2 e 1.5 verdes
- [x] 2.5 Incluir `Authorization` em `allowedHeaders` do CORS, garantir que o `ProxyService` não repassa `Authorization` nem cookies e que logs não registram segredos; verificar com teste de preflight e `grep` do log no teste
- [x] 2.6 `npm run lint`, `npx prettier --check "src/**/*.{ts,js}"` e `npm run test:coverage` em `gateway-api`; verificar com as três saídas sem erro

## 3. Frontend (agente: frontend)

- [x] 3.1 Criar o cliente admin e a sessão em memória (login, refresh silencioso ao abrir, logout, refresh único em voo); verificar com o teste 1.6 verde
- [x] 3.2 Excluir `/api/auth/*` do bloqueio global de rate limit em `lib/errors` e nos clientes axios; verificar com o cenário "Login excedeu o limite" do teste 1.6
- [x] 3.3 Criar `src/app/admin/page.tsx` (login, remover avaliação, atualizar clima de uma cidade, popular data) com `noindex` e sem link de navegação; verificar com `npm run build` gerando `out/admin.html`
- [x] 3.4 Remover o botão de remover de `/dashboard/nps` e a ação de popular do `CalendarHeatmap`, mantendo `useDeleteNpsResponse` e `weatherApi.populate` para o admin; verificar com `npm test` e `npm run typecheck` sem erro
- [x] 3.5 `npm run lint` e `npm run test` no frontend; verificar com as saídas sem erro

## 4. Infra e configuração (agente: deploy)

- [x] 4.1 Repassar `ADMIN_USERNAME`, `ADMIN_PASSWORD_HASH` e `JWT_SECRET` ao serviço `gateway-api` no `docker-compose.yml` sem valor padrão; documentar no `.env.example` a geração (`openssl rand -base64 48` e hash bcrypt) e o `$$` no compose; verificar com `docker compose config` mostrando o hash intacto
- [x] 4.2 Confirmar que `nginx/nginx.dev.conf` e `nginx.prod.conf` repassam `Set-Cookie`, `Cookie` e `Authorization` em `/api/` e que `/admin` resolve para `admin.html`; verificar com `docker compose up --build -d gateway-api nginx` e `curl -i -X POST localhost/api/auth/login` mostrando `Set-Cookie` com os atributos
- [x] 4.3 Atualizar `README.md` (trecho "preparado para JWT" e arquitetura do gateway) e o `security-checklist` removendo o risco conhecido de rota aberta; verificar com `grep -n "sem autentic" -i README.md` sem ocorrência obsoleta

## 5. Revisão e ativação (agentes: reviewer, operador)

- [x] 5.1 Revisar o diff com `bmad-review-adversarial-general` e `bmad-review-edge-case-hunter` e o checklist de segurança; verificar com `bmad-tea-trace` mostrando cada cenário da change com teste e `openspec validate --all --strict` verde
- [x] 5.2 (operador) Gerar `ADMIN_PASSWORD_HASH` e `JWT_SECRET`, gravar no `.env` da VM e reconstruir o `gateway-api` (skill `prod-deploy`, só com pedido); verificar com login real em `/admin`, remoção de uma avaliação de teste e `DELETE` anônimo respondendo 401 (feito em 2026-12-08 no deploy da v1.3.0: login 200, senha errada 401, refresh 200, cookie HttpOnly/Secure)

## Pendências no arquivamento (2026-12-08)

As tarefas ainda abertas acima dependem do dono ou de um run real do GitHub Actions e foram consolidadas em [`docs/runbooks/pendencias-operador.md`](../../../../docs/runbooks/pendencias-operador.md).
