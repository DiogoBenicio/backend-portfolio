## Context

O gateway (Fastify 4, 96 MB) é o único ponto entre o Nginx e as APIs internas, não tem banco e hoje só encaminha: o `ProxyService` repassa só `content-type`, então nem cookie nem `Authorization` chegam aos upstreams. As rotas de escrita ou de custo que existem de fato são:

| Rota (pelo gateway) | Efeito | Decisão |
|---|---|---|
| `POST /api/nps/responses` | grava avaliação (objetivo da página NPS) | pública |
| `DELETE /api/nps/responses/:id` | apaga avaliação | protegida |
| `POST /api/weather/refresh` | consulta a OpenWeather e grava | protegida |
| `POST /api/weather/populate` | consulta Open-Meteo ou OpenWeather e grava (hoje chamada pelo heatmap do calendário) | protegida |
| `PUT`, `PATCH`, `DELETE` em `/api/weather/*` e `/api/nps/*` | o gateway as encaminha, as APIs respondem 404 ou 405 | protegidas (negado por padrão) |
| todos os `GET` (inclui `geocode`, `by-coords`, `sensors`) | leitura; o custo de cota já é limitado por IP | públicos |

## Goals / Non-Goals

**Goals:** nenhuma escrita destrutiva ou de custo sem credencial; decisão num único lugar; sessão que sobrevive a 15 min sem guardar token no storage do browser; detecção de roubo de refresh token.
**Non-Goals:** múltiplos usuários, papéis, cadastro, recuperação de senha, MFA, auth nas APIs internas, OAuth/OIDC, persistência de sessões entre restarts.

## Decisions

- **Autenticação só no gateway.** As APIs internas não ficam expostas (rede do compose) e não ganham dependência de JWT. Alternativa: validar também na nps-api e na weather-api (defesa em profundidade). Descartada: duplica segredo e código em três serviços para uma ameaça que só existe se alguém já estiver dentro da rede do compose.
- **Negado por padrão para escrita, com allowlist de uma rota pública** (`POST /api/nps/responses`). Alternativa: lista de rotas protegidas. Descartada: uma rota de escrita nova ficaria aberta por esquecimento, e o gateway já encaminha `PUT`/`PATCH` para qualquer caminho.
- **Hash bcrypt (`bcryptjs`, custo 12).** Alternativa: argon2id (`argon2` ou `@node-rs/argon2`). Descartada: o gateway tem 96 MB e `--max-old-space-size=64`; argon2id com os parâmetros recomendados reserva ~19 MiB por verificação, fora do heap, e a imagem alpine precisaria de binário nativo. `bcryptjs` é JavaScript puro, sem build nativo, com memória desprezível; ~250 ms por verificação é aceitável com 5 logins por minuto. O hash tem `$`, então no compose precisa de `$$`; a tarefa de operação documenta isso.
- **JWT HS256 com `jose`.** Um único serviço assina e valida, então segredo simétrico basta. Alternativa: EdDSA. Descartada: o ganho (chave pública distribuível) não se aplica, e chave privada em env é mais difícil de operar que um segredo de 32+ caracteres. O verificador fixa `algorithms: ["HS256"]` (bloqueia `none` e confusão de algoritmo), exige `iss=portfolio-gateway`, `sub` igual ao admin e `exp`. Access token de 15 min, sem dados pessoais.
- **Refresh token opaco, não JWT.** 32 bytes aleatórios em base64url; o gateway guarda só o SHA-256 dele numa `Map` por família (`familyId` → hash vigente, hashes já usados, `expiresAt`). Rotação em todo uso; apresentar hash já usado revoga a família (roubo provável). Limite de 5 famílias simultâneas (a mais antiga sai) e varredura de expirados a cada refresh.
- **Revogação em memória da instância única.** Trade-off explícito: reiniciar o gateway (deploy, crash) apaga as famílias e o administrador refaz login; um access token já emitido continua válido até expirar (≤ 15 min) mesmo após logout ou restart. Aceito: um único administrador, um deploy por vez, 15 min de janela e nenhuma outra instância. Alternativas descartadas: (a) Postgres: o gateway não tem banco, e ligá-lo ao `nps_db` quebra o isolamento do SOA e acopla o gateway ao ciclo de vida do banco; (b) Redis: container novo, ~30 MB, sem folga nos 900 MB de limites da VM; (c) refresh JWT sem estado: simples, mas sem revogação nem detecção de reuso; (d) arquivo em volume: persiste, mas adiciona estado em disco e corrida de escrita sem ganho real. Se o gateway virar multi-instância, mover para um armazenamento compartilhado vira nova change.
- **Cookie `refresh_token`:** `HttpOnly; Secure; SameSite=Strict; Path=/api/auth; Max-Age=604800`. O `Path` mantém o cookie fora de `/api/weather` e `/api/nps`. Como as rotas protegidas usam `Authorization` (nunca cookie), CSRF não se aplica a elas; em `/api/auth/refresh` e `/logout` o `SameSite=Strict` cobre o caso. `Secure` funciona em `http://localhost` no Chromium e no Firefox (tratado como contexto seguro); Safari local pode exigir HTTPS.
- **Erro de login genérico e custo constante.** Usuário inexistente executa `bcrypt.compare` contra um hash fictício, para o tempo não revelar o usuário. A comparação do username usa `timingSafeEqual`.
- **401 x 403.** 401 = sem token ou expirado (o cliente tenta refresh); 403 = token que não deveria existir (assinatura, algoritmo ou claims inválidos; o cliente vai ao login sem tentar refresh). `/api/auth/login` usa 401 para credencial errada e o cliente de admin NÃO tenta refresh nas rotas `/api/auth/*`.
- **Rate limit.** Plugin `@fastify/rate-limit` já usado, com `config.rateLimit` por rota: login 5/min, refresh e logout 30/min, por `request.ip` (primeiro proxy). O 429 reaproveita o contrato existente; por isso o frontend precisa ignorar `/api/auth/*` no bloqueio global de 1 h (senão errar a senha cinco vezes bloquearia o site inteiro do visitante).
- **Frontend.** Cliente axios próprio para admin, com `withCredentials` só nas chamadas `/api/auth/*` e interceptor que anexa o Bearer e faz um único refresh em voo (promessa compartilhada) ao receber 401. Token em variável de módulo, nunca em `localStorage`. O Next.js segue em static export: `/admin` é uma página cliente comum, sem middleware nem API route; a proteção real é a do gateway, a página só esconde a interface.
- **Nginx e CSP sem mudança.** `/api/` já repassa `Set-Cookie`, `Cookie` e `Authorization`; `connect-src 'self'` cobre as chamadas. `add_header` do cookie é do gateway, não do Nginx. A confirmar na tarefa de verificação, não presumir: se o proxy descartar `Set-Cookie`, ajustar `nginx/`.
- **CORS.** O gateway já tem `credentials: true`; falta `Authorization` em `allowedHeaders`. Em produção tudo é mesma origem via Nginx, então o CORS só importa em dev e para impedir origens externas.
- **Ordem do hook.** `onRequest` global do gateway decide pela tabela de rotas (método + caminho já normalizado por `rewriteUrl`) antes do proxy e do rate limit pesado, para que 401 nunca chegue ao upstream. A decisão fica numa função pura (`isProtected(method, path)`), testável sem subir o Fastify.
- **Falha fechada.** Sem `ADMIN_PASSWORD_HASH` ou `JWT_SECRET` válido, login e rotas protegidas respondem 503; o gateway não aborta no startup para não derrubar o site público por causa de uma configuração só do admin.

## Risks / Trade-offs

- [Perda de sessão a cada deploy] → login de novo; custo baixo com um único administrador.
- [Access token vivo até 15 min após logout ou roubo] → expiração curta; sem lista de revogação de access token, de propósito.
- [bcrypt bloqueia o event loop?] → `bcryptjs` assíncrono cede o loop; com 5 tentativas por minuto por IP o impacto é limitado. O limite global de 500/min por IP continua valendo.
- [Botões de popular e remover somem do site público] → mudança de comportamento intencional; o heatmap passa a mostrar só dados existentes. Registrado como questão aberta.
- [Hash no `.env` com `$`] → o compose interpreta `$`; documentar `$$` e validar com `docker compose config`.
- [Sessão perdida confunde o operador] → a tela mostra "Sessão expirada" em vez de erro genérico.

## Migration Plan

1. Merge sem variáveis na VM: tudo público funciona; rotas protegidas e `/api/auth/login` respondem 503 (falha fechada). O botão de remover some do site público.
2. O operador gera o hash e o segredo, grava no `.env` da VM e reconstrói o `gateway-api` (CLAUDE.md: `up --build`, nunca só restart).
3. Rollback: reverter o commit e reconstruir; nenhum dado é migrado.

## Open Questions

- A carga de datas (`populate`) deve continuar disponível a visitantes com limite menor, em vez de só ao administrador? A change assume só administrador, pelo custo de cota e escrita no banco.
- O nome da página (`/admin`) é suficiente ou deve ter caminho menos óbvio? Sem segredo no caminho; a proteção é a autenticação.
