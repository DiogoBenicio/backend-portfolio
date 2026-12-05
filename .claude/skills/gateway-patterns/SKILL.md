---
name: gateway-patterns
description: Regras do gateway-api (Fastify 4, SOA) — roteamento/rewrite, proxy, sanitização de erros, CORS, métricas, INMET. Use em `gateway-api/`.
---

# gateway-api — padrões

## Camadas (`src/`)

`config/` (`env.ts`, `routeConfig.ts`) · `middleware/requestLogger.ts` · `routes/` (`proxyRoutes.ts`, `metricsRoutes.ts`) · `services/ProxyService.ts` · `utils/logger.ts` · `server.ts` (plugins, health, error handlers). Rota → service; nada de axios direto na rota.

## Roteamento (`routeConfig.ts`)

| Entrada | Upstream |
|---|---|
| `/api/weather/health` | `weather-api:8080/actuator/health` |
| `/api/weather/*` | `weather-api:8080/api/v1/weather/*` |
| `/api/nps/*` | `nps-api:3001/api/v1/nps/*` |
| `/api/health`, `/health` | local |
| `/api/v1/health` | local + checagem do nps |
| `/api/metrics` | métricas de host/processo (os, statfs) |
| `/api/inmet-alerts` | RSS do INMET parseado, timeout 8 s, falha → `[]` |

Upstream novo: entrada em `UPSTREAMS` + regra em `PATH_REWRITES` + teste em `routeConfig.test.ts`.

## Rate limit

Limites, formato do 429 e dependência do frontend: `rate-limit-contract`. `trustProxy: 1` — não aumente sem rever a origem do IP.

## Proxy (`ProxyService`)

- Repassa só `content-type`; gera `x-request-id`, acrescenta `x-forwarded-for`, `x-forwarded-by: api-gateway`. Não repasse cookies/Authorization sem decisão registrada.
- Timeout 15 s. `ECONNREFUSED/ENOTFOUND/ECONNRESET` → 503; `ETIMEDOUT/ECONNABORTED` → 504; outra falha → 502.
- 5xx do upstream sem JSON → corpo sanitizado (`Service Error`), nunca vaza HTML/stack.

## Erros

`{ status, error, message }` em pt-BR. Validação → 422; ≥ 500 → "Erro interno do servidor"; 404 próprio do gateway.

## Auth

**Não há auth ativa.** A arquitetura está preparada para JWT/OAuth2, mas qualquer auth nova exige change do OpenSpec (afeta frontend, CORS e nginx).

## Testes

Jest + ts-jest + `axios-mock-adapter` em `src/__tests__/`; env mockado em `src/__mocks__/env.ts`. Comandos: `service-commands`.
