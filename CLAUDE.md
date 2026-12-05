# Portfolio Backend

Portfólio full stack em microsserviços containerizados (hexagonal, SOA, reverse proxy, observabilidade). Produção numa VM OCI Always Free (1 OCPU, 1 GB) com HTTPS Let's Encrypt.

| Serviço | Stack | Porta interna |
|---|---|---|
| nginx | Nginx 1.27 — **único entry point** (80/443); serve o frontend estático | 80/443 |
| gateway-api | Fastify (SOA) — proxy, rate limit, CORS | 4000 |
| nps-api | Fastify + Prisma (hexagonal) | 3001 |
| weather-api | Java 21 + Spring Boot + JPA (hexagonal) | 8080 |
| postgres | PostgreSQL 15 | 5432 |

Pastas: `nginx/` · `frontend/` (Next.js 14 static export) · `gateway-api/` · `nps-api/` · `weather-api/` · `infra/terraform/` · `openspec/` (specs = fonte da verdade).

## Regras críticas

- Mudou código → `docker compose up --build -d <serviço>` (nunca só restart; frontend → `nginx`). Detalhes: skill `infra-ops`.
- Lint antes de commit e comandos de teste: skill `service-commands`.
- Release: skill `release-versioning`. Produção: skill `prod-deploy` (só com pedido).
- Nunca commitar `.env`, `terraform.tfvars`, `*.tfstate`; nunca `terraform apply/destroy` nem `down -v` sem pedido.

## Fluxo: OpenSpec + qualidade BMAD

Mudança de comportamento passa por change do OpenSpec (`/openspec-propose` → `/openspec-apply-change` → `reviewer` → `/openspec-archive-change`); cenários `#### Scenario:` são os critérios de aceite. Do BMAD usamos só as skills de qualidade, encaixadas nas fases (mapa na skill `test-strategy`). Validar: `openspec validate --all --strict`.

## Delegação e modelos

Agentes em `.claude/agents/` pré-carregam o mínimo e puxam skills sob demanda. Para economizar tokens, delegue:
- busca/leitura ampla → `scout` (haiku) · rodar testes/lint/build/plan → `runner` (haiku) · git/OpenSpec mecânico → `git-ops` (haiku)
- uma tarefa de código → `backend` / `frontend` / `deploy` / `test-engineer` (sonnet) · revisão → `reviewer` (sonnet)
- `architect` (modelo da sessão) só para decisões que cruzam camadas.
