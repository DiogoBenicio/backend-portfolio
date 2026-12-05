---
name: frontend-ui
description: Padrões do frontend (Next.js 14 static export, TanStack Query, shadcn/ui) — estrutura, clientes, cache, tema, mapas, Vitest. Use em `frontend/`.
---

# frontend — padrões

## Restrições de plataforma

- **Static export** (`output: 'export'` no build): sem SSR, sem Server Actions, sem API routes, sem `rewrites` em produção. Tudo client-side; em dev, `next.config` faz rewrite de `/api/*` para o gateway local.
- O build vai para dentro da imagem **nginx** (não há container `frontend`). Mudou frontend → `docker compose up --build -d nginx`.
- Variáveis `NEXT_PUBLIC_*` vão para o bundle: **nunca segredo**. Nada de chamar provedores com chave no browser: geocoding e clima por coordenadas via `weatherApi` (`/api/weather/geocode`, `/geocode/reverse`, `/current/by-coords`), tiles via `/tiles/owm/<camada>/{z}/{x}/{y}.png`.

## Estrutura (`src/`)

`app/` (páginas: `/`, `/dashboard/{weather,map,nps,ecosystem}`; `providers.tsx`) · `components/{ui,layout,landing,weather,nps,map,ecosystem}` · `context/RateLimitContext.tsx` · `hooks/use*.ts` (um hook por consulta) · `lib/api/{weatherClient,npsClient}.ts` · `lib/errors.ts` · `lib/utils/` · `types/`.

## Dados

- Toda chamada ao backend passa por `/api/*` (Nginx → gateway). Nunca chame weather-api/nps-api direto.
- Clientes axios em `lib/api`; componente nunca usa axios: usa um hook TanStack Query.
- `QueryClient` padrão: `staleTime` 60 s, sem refetch on focus, sem retry para `RateLimitError`.
- `staleTime` por hook: current/forecast/calendar 5 min · sensors/history/windfield 10 min · NPS 30 s (refetch 60 s) · health 25 s (refetch 30 s) · métricas 4 s (refetch 5 s) · INMET 30 min · IBGE `Infinity`. Ao parar de responder (status error), polling para (`refetchInterval` retorna `false`).

## 429 e usage gate

Siga `rate-limit-contract`; nunca trate 429 caso a caso em componente.

## UI

- shadcn/ui (Radix) em `components/ui` — reutilize antes de criar. `cn()` de `lib/utils/cn`.
- Tema via `next-themes`, **escuro por padrão**, sem tema do sistema.
- Mapas: Leaflet/react-leaflet só em componente client com import dinâmico (sem `window` no build). Domínio externo novo (tiles, APIs) exige atualizar a CSP em `nginx/security-headers.conf`.
- Estados de carregando, vazio e erro em toda tela que consulta dados.
- `'use client'` só quando há estado/efeito/browser API.

## Testes e lint

Vitest + Testing Library em `src/__tests__/`. Comandos: `service-commands`. Para mockar módulo usado na factory do `vi.mock`, declare os mocks com `vi.hoisted` e importe o módulo testado estaticamente (sem `await import` no topo, que o `tsc` rejeita).
