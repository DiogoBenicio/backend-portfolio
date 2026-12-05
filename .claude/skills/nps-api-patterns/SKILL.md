---
name: nps-api-patterns
description: Hexagonal e regras da nps-api (Fastify 5, Prisma) — camadas, cálculo de NPS e zonas, schemas, erros, migrations. Use em `nps-api/`.
---

# nps-api — padrões

## Camadas (`src/`)

| Pasta | Papel |
|---|---|
| `domain/model` | `NpsResponse` (+ `isValidScore`), `NpsSummary` (+ `classifyScore`, `calculateNps`, `getZone`) — funções puras |
| `domain/port/in` | `SubmitNpsScoreUseCase`, `GetNpsSummaryUseCase`, `ListNpsResponsesUseCase` |
| `domain/port/out` | `NpsResponseRepository` |
| `domain/service` | implementações dos use cases (recebem o repositório no construtor) |
| `adapter/in/http` | `NpsController.ts` (rotas) + `schema/submitNpsSchema.ts` (JSON Schema) |
| `adapter/out/database` | `PrismaNpsResponseRepository` (traduz erros Prisma) |
| `main.ts` | wiring manual + bootstrap; `server.ts` = Fastify, CORS, Swagger, error handler |

Domínio nunca importa Prisma nem Fastify. Regra nova → função pura no model + teste; persistência nova → método no port + adapter Prisma.

## Regras de domínio

- Score inteiro 0–10. Promotor 9–10, passivo 7–8, detrator 0–6.
- NPS = `round((promotores − detratores) / total × 100)`; total 0 → 0 e zona `Sem dados`.
- Zonas: `< 0` Crítico · `0–50` Aperfeiçoamento · `51–75` Qualidade · `> 75` Excelência.
- `page` default `portfolio`; `comment`/`name` com `trim()`, vazio vira `undefined`.
- Resumo lê no máximo 10 000 respostas; acima disso marca `truncated: true`.

## Rotas (`/api/v1/...`)

`POST /nps/responses` (201) · `GET /nps/summary?page=` · `GET /nps/responses?page=&limit=1..100&offset=0..100000` · `DELETE /nps/responses/:id` (204/404/422) · `GET /health` · Swagger em `/documentation`.

## Contrato de erro

`{ status, error, message }`, mensagem em pt-BR. Validação de schema Fastify → **422** (não 400). Prisma `P2025` → 404, `P2023` → 422, demais → 500 genérico sem detalhe do banco.

## Prisma

Schema em `prisma/schema.prisma`, banco `nps_db`. Mudança de schema: `npx prisma migrate dev --name <nome>` local, commitar a migration; o container roda `prisma migrate deploy` no `entrypoint.sh`. `binaryTargets` inclui `linux-musl-openssl-3.0.x`. Client gerado em `src/generated/` não é versionado.

## Testes

Vitest em `src/test/*.test.ts` (services com repositório fake, models, controller via `fastify.inject`, repositório com Prisma mockado). Comandos: `service-commands`.
