---
name: rate-limit-contract
description: Contrato do 429 entre gateway e frontend — corpo, headers, bloqueio de 1 h no localStorage. Use ao mexer em rate limit em qualquer lado.
---

# Contrato 429

- **Gateway** (`@fastify/rate-limit`, chave = IP, `trustProxy: 1`): global 500/min; `/api/weather/sensors|calendar|populate` e `/api/nps/*` 300/min; OPTIONS fora.
- Corpo: `{ status:429, error, message:"Muitas requisições…", retryAfter, retryAfterMs }` + headers `x-ratelimit-*` e `retry-after`.
- **Frontend**: `isGatewayRateLimit` (`lib/errors.ts`) reconhece só esse 429 (com `retryAfterMs`) ou o 500 legado "Muitas requisições" → evento `window` `rate-limit` + `RateLimitError`. 429 do provedor (sem `retryAfterMs`) é erro comum.
- `RateLimitProvider` bloqueia por **1 h** em `localStorage['rl-blocked-until']` (sobrevive a reload). Sem retry para `RateLimitError`; nunca trate 429 em componente.
- Mudar o formato quebra o outro lado: altere os dois na mesma change.
