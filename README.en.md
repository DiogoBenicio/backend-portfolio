# Backend Portfolio — Diogo Silveira Benício

English | [Português](README.md)

> Full Stack Engineer | Node.js • React • Java • PostgreSQL | Cloud & Data Platforms

Technical portfolio with 5 interconnected microservices showcasing hexagonal architecture, SOA, layered security and containerized infrastructure. Running in production on Oracle Cloud (OCI) with HTTPS via Let's Encrypt.

[![Version](https://img.shields.io/badge/version-v1.4.2-blue?style=flat-square)](https://github.com/DiogoBenicio/backend-portfolio/releases/tag/v1.4.2)
[![Live](https://img.shields.io/badge/live-diogoportfolio.opiniaolivre.com-green?style=flat-square)](https://diogoportfolio.opiniaolivre.com)
[![CI](https://github.com/DiogoBenicio/backend-portfolio/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/DiogoBenicio/backend-portfolio/actions/workflows/ci.yml)

![Demo: browsing the production site (weather, map, NPS and observability) and a CI run on GitHub Actions](docs/assets/demo.gif)

---

## What this project demonstrates

| | |
|---|---|
| **Complete system in production** | Frontend, gateway, two APIs and a database running on Oracle Cloud with a custom domain, HTTPS and automatic certificate renewal |
| **Continuous delivery** | Every pull request and every push to `main` goes through lint, tests and image builds on GitHub Actions; `main` deploys itself to the VM, rebuilds only the changed services and validates with a smoke test |
| **Infrastructure as code** | OCI network, VM, budget, backup and alarms in Terraform, imported from the real environment without recreating anything |
| **Architecture built for change** | Hexagonal in Java and in Node: swapping Elasticsearch for PostgreSQL did not touch a single use case |
| **Layered security** | Nginx as the only web entry point (80 → 443), TLS 1.2/1.3, CSP, per-route rate limiting, fail2ban, OpenWeather key kept in the backend only (the build fails if it leaks into the bundle) |
| **Engineering process** | Behavior described in versioned specs (OpenSpec), with scenarios as acceptance criteria and a changelog per release |
| **Blameless post-mortems** | Production incidents recorded with a timeline verifiable in git and traceable actions: [gateway returning 500 instead of 429 and exposed OpenWeather key](docs/postmortems/README.md) (in Portuguese) |

### By the numbers

| Metric | Value |
|---|---|
| Automated tests | **383** in v1.2.0 (150 JUnit · 73 Jest · 67 + 93 Vitest), all running in CI |
| Ports open to the internet | **3**: 443, 80 (only redirects to 443) and 22 (key only, with fail2ban); database and APIs have no published port |
| Container memory limits | **900 MB** across the 4 limited services (postgres 256 · weather 420 · nps 128 · gateway 96); nginx unlimited, a few MB |
| Monthly infrastructure cost | **US$ 0**, with a budget alert above US$ 1 |
| Languages in production | Java 21 · TypeScript (Node 20 and Next.js 14) |
| Performance (k6, measured locally) | p95 of **~7 ms** on cached and database reads at 6 req/s, 0% errors; rate limit proven (429 on the 501st request and on the 61st geocoding request). Development machine, not the VM: [methodology and numbers](docs/performance.md) |

---

## Where to start

Five files to understand the architecture in five minutes, in this order:

| # | File | What it shows | What to look for |
|---|---|---|---|
| 1 | [`docker-compose.yml`](docker-compose.yml) | The whole topology: the 5 services (plus certbot and seeds) on an internal network, with only nginx exposed to the internet | The `mem_limit` values that make everything fit in 1 GB and the healthchecks that order the startup |
| 2 | [`nginx/nginx.prod.conf`](nginx/nginx.prod.conf) | The only web entry point: TLS, security headers and proxy to the gateway | The 80 → 443 redirect, the security headers include (CSP in `security-headers.conf`) and the map tile proxy, which keeps the OpenWeather key on the server |
| 3 | [`gateway-api/src/config/routeConfig.ts`](gateway-api/src/config/routeConfig.ts) | The rewrite that maps the public `/api/*` routes to the internal services | How each prefix becomes an upstream and an internal path, in a single place |
| 4 | [`WeatherDataRepository.java`](weather-api/src/main/java/com/portfolio/weatherapi/domain/port/out/WeatherDataRepository.java) with [`PostgresWeatherAdapter.java`](weather-api/src/main/java/com/portfolio/weatherapi/adapter/out/postgres/PostgresWeatherAdapter.java) | Hexagonal architecture in practice: the outbound port and the adapter that replaced Elasticsearch | The port with no framework dependency at all, and the adapter as the only place that knows about PostgreSQL |
| 5 | [`.github/workflows/ci.yml`](.github/workflows/ci.yml) | Continuous delivery: lint, tests, image build and scan, deploy to the VM | The Trivy gate, the selective rebuild and the smoke test after the deploy |

The behavior of each service is specified in [`openspec/specs/`](openspec/specs). To run everything locally: `cp .env.example .env && make dev` (details in [How to run](#how-to-run)).

---

## Stack

### Infrastructure
![Nginx](https://img.shields.io/badge/Nginx-009639?style=for-the-badge&logo=nginx&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-2496ED?style=for-the-badge&logo=docker&logoColor=white)
![Oracle Cloud](https://img.shields.io/badge/Oracle_Cloud-F80000?style=for-the-badge&logo=oracle&logoColor=white)
![Let's Encrypt](https://img.shields.io/badge/Let's_Encrypt-003A70?style=for-the-badge&logo=letsencrypt&logoColor=white)

### API Gateway
![Node.js](https://img.shields.io/badge/Node.js_20-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Fastify](https://img.shields.io/badge/Fastify-000000?style=for-the-badge&logo=fastify&logoColor=white)

### Weather API
![Java](https://img.shields.io/badge/Java_21-ED8B00?style=for-the-badge&logo=openjdk&logoColor=white)
![Spring Boot](https://img.shields.io/badge/Spring_Boot_3.3-6DB33F?style=for-the-badge&logo=springboot&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL_15-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)

### NPS API
![Node.js](https://img.shields.io/badge/Node.js_20-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Fastify](https://img.shields.io/badge/Fastify-000000?style=for-the-badge&logo=fastify&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL_15-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-2D3748?style=for-the-badge&logo=prisma&logoColor=white)

### Frontend
![Next.js](https://img.shields.io/badge/Next.js_14-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React-61DAFB?style=for-the-badge&logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)
![shadcn/ui](https://img.shields.io/badge/shadcn%2Fui-000000?style=for-the-badge&logo=shadcnui&logoColor=white)
![Recharts](https://img.shields.io/badge/Recharts-22B5BF?style=for-the-badge&logo=recharts&logoColor=white)
![Leaflet](https://img.shields.io/badge/Leaflet-199900?style=for-the-badge&logo=leaflet&logoColor=white)

---

## Projects

| Project | Stack |
|---|---|
| [nginx](./nginx) | Nginx 1.27 |
| [gateway-api](./gateway-api) | Node.js 20 + Fastify + Rate Limiting |
| [weather-api](./weather-api) | Java 21 + Spring Boot 3.3 + PostgreSQL |
| [nps-api](./nps-api) | Node.js 20 + Fastify + Prisma + PostgreSQL 15 |
| [frontend](./frontend) | Next.js 14 + shadcn/ui + Tailwind |

---

## Security Architecture

```
Internet
   ↓
Nginx (HTTPS/TLS) ──── single entry point ────────────────────
   │   • TLS 1.2/1.3 + Let's Encrypt
   │   • HSTS, CSP, X-Frame-Options, X-Content-Type-Options
   │   • HTTP → HTTPS redirect
   │
   ├── /          → Next.js Frontend (static files)
   │
   └── /api/*     → API Gateway
                       │
                       ├── Rate limiting (500 req/min per IP)
                       ├── Origin-based CORS
                       ├── Structured request logging
                       ├── Admin auth: JWT (HS256, 15 min) + refresh in HttpOnly cookie
                       │   (writes/costly calls protected; only POST /api/nps/responses and GETs are public)
                       │
                       ├── /api/weather/* → Weather API
                       │                        └── PostgreSQL
                       └── /api/nps/*    → NPS API
                                                └── PostgreSQL
```

**Attack surface:** before, 5 exposed ports → now **1 port** (Nginx)

---


## CI/CD

```mermaid
flowchart LR
    dev[push / PR] --> ci
    subgraph ci [GitHub Actions · CI]
        direction TB
        gw[gateway-api<br/>prettier · eslint · tsc · jest]
        nps[nps-api<br/>prettier · eslint · tsc · vitest]
        fe[frontend<br/>prettier · next lint · typecheck · vitest]
        wa[weather-api<br/>mvn verify · ITs on real PostgreSQL]
        ct[contract<br/>Pact: consumer → providers + gateway]
        img[build of the 4 Docker images<br/>+ leaked key check<br/>+ Trivy CRITICAL/HIGH]
        e2e[e2e<br/>Playwright · real stack + WireMock]
    end
    dev --> codeql[CodeQL<br/>JS/TS · Java]
    ci -->|main only, all green| deploy
    subgraph deploy [deploy job]
        direction TB
        ssh[SSH with pinned host key] --> pull[git merge --ff-only of the tested commit]
        pull --> diff[changed-services.sh<br/>diff → services]
        diff --> build[docker compose up --build<br/>one service at a time + nginx reload]
        build --> smoke[HTTPS smoke test<br/>/ · /api/health · /api/weather/health]
        smoke --> e2es[E2E smoke @smoke<br/>read-only]
    end
    deploy --> oci[(OCI VM)]
```

- **Integration and contract:** weather-api and nps-api test persistence against a real PostgreSQL 15 (Testcontainers); the frontend generates pacts in [`contracts/pacts`](./contracts) and the APIs verify them, with the gateway `PATH_REWRITES` tied to them by a test.
- **Selective rebuild:** `scripts/ci/changed-services.sh` turns the diff into compose services. Changed `gateway-api/` → gateway only; changed `frontend/` or `nginx/` → nginx only; changed `docker-compose.yml` → everything; docs only → nothing.
- **One deploy at a time:** `concurrency` without cancellation, because two simultaneous builds do not fit in the 1 GB VM.
- **A failed deploy is redone:** the diff base is the last successfully deployed commit (`.deployed-sha` on the VM), not the last `git pull`. Re-running an old run does nothing.
- **Fail closed:** a VM checkout outside `main` or with local changes stops the deploy before any build.
- **No third-party action holds the production secret:** plain SSH, with key and `known_hosts` coming from secrets.
- **Fork-safe:** without the secrets, the deploy is skipped with a warning and CI still counts.

To enable the deploy: a `production` environment with *Deployment branches* restricted to `main`, and in it (not in the repository) the secrets `OCI_SSH_HOST`, `OCI_SSH_USER`, `OCI_SSH_KEY`, `OCI_SSH_KNOWN_HOSTS` (output of `ssh-keyscan <host>`) and the variable `PROD_DOMAIN`. Use a key dedicated to the deploy, with `restrict` in `authorized_keys`.

### Supply chain security

- **Trivy on the images:** each of the 4 images is scanned in the `docker-build` job; CI fails on CRITICAL or HIGH vulnerabilities that already have a fix (unfixed ones do not block). Results go as SARIF to the Security tab on pushes and on pull requests from the repository itself.
- **Exceptions with a deadline:** an accepted CVE goes into `.trivyignore` with `motivo` (reason) and `revisar até` (review by); `scripts/ci/check-trivyignore.sh` fails CI if the justification is missing or the date has passed.
- **CodeQL:** a dedicated workflow (`codeql.yml`) analyzes JavaScript/TypeScript and Java on every pull request to `main` and every Monday, catching new flaws in old code. It runs separately from CI, so the deploy does not wait for it.
- **Dependabot:** every Monday at 08:00 (America/Sao_Paulo) it opens pull requests for npm (gateway, nps and frontend), Maven, base images of the Dockerfiles and the compose file, and GitHub Actions. Minor and patch updates are grouped into one pull request per ecosystem and directory; majors get their own pull request. Each pull request goes through the full CI, Trivy included, and is merged only if everything stays green.
- **Actions pinned by SHA:** every `uses:` points to the full commit, with the tag in a comment (`@<sha> # v4.4.0`). A rewritten tag in the action's repository does not change what runs in the pipeline that holds the production SSH key; Dependabot updates SHA and comment together.

### E2E tests

- **`e2e/` package:** Playwright (Chromium) reaches the site only through the Nginx origin, exercising browser → Nginx → gateway → API → database: search a city and see the current weather, submit an NPS rating and see it in the list and summary, an API failure in one block without taking the panel down, and the admin flow.
- **No secrets and no external network in CI:** the `e2e` job brings the stack up with `docker-compose.e2e.yml`, which swaps OpenWeather for a WireMock container (CI only) and uses a fake key and throwaway admin credentials. The browser aborts any origin other than the application.
- **Failures leave evidence:** trace, video, screenshots, HTML report and container logs become artifacts; the job is in the deploy `needs`.
- **Read-only production smoke:** after the HTTP smoke, the deploy runs the `@smoke` suite with a write guard (only `GET`/`HEAD`/`OPTIONS`; a `POST` fails the test) and without opening endpoints that persist data. Local usage: [`e2e/README.md`](e2e/README.md).

---

## Technical decisions and trade-offs

| Decision | Why | Accepted cost |
|---|---|---|
| Nginx as the only entry point, frontend as static export | One exposed port, TLS and CSP in a single place, no Node runtime for the frontend | No SSR; data is always fetched on the client |
| Own Fastify gateway instead of Nginx alone | Per-route rate limiting, CORS, sanitization of upstream errors and a single point for future authentication | One more network hop and one more service to maintain |
| Hexagonal in the APIs | Framework-free domain; swapping the database or the weather provider means swapping an adapter | More files and interfaces than a plain CRUD |
| Shared PostgreSQL instead of Elasticsearch | ~40 MB versus ~600 MB idle; makes the free tier viable | No native full-text search (not used here) |
| Deterministic ID `{city}-{YYYY-MM-DD-HH}` for weather readings | Writing the same hour twice is idempotent, no duplicates | Fixed one-hour granularity |
| Images built on the VM during deploy, no registry | No registry credential on the VM and the same flow as the manual deploy | The build competes for memory with production; the selective, serial rebuild reduces but does not remove the peak. Next step: publish the images to GHCR from CI and have the VM only pull |
| Terraform by importing the existing environment | Bring production into code without downtime or recreation | Resources with `prevent_destroy` and `ignore_changes` require explicit changes to evolve |

---

## Per-project architectures

**Weather API & NPS API** — Hexagonal Architecture (Ports & Adapters):
- `domain/` — pure entities and business logic, zero framework dependencies
- `domain/port/in/` — use cases (driving interfaces)
- `domain/port/out/` — outbound ports (driven interfaces)
- `adapter/in/` — REST controllers
- `adapter/out/` — repositories and external clients

**Gateway API** — SOA Layered Architecture:
- `config/` — static configuration (env, upstreams, rewrite rules)
- `services/` — ProxyService (HTTP proxy with timeout and error mapping)
- `middleware/` — requestLogger (structured logging), extensible for auth
- `routes/` — proxyRoutes (`/api/weather/*`, `/api/nps/*`), metricsRoutes

---

## Architecture Decision: PostgreSQL instead of Elasticsearch

The Weather API was originally designed with **Elasticsearch 8** as its historical persistence store — a valid technical choice for full-text search and time-series aggregations. Elasticsearch shows up in the badges, the architecture diagram and the service documentation because **it is part of the portfolio as a design choice**.

In practice, however, Elasticsearch alone consumes ~512–700 MB of heap, which rules out deploying on any free-tier cloud instance (usually 1 GB of total RAM). So that the portfolio could run in production at no cost, the **outbound adapter** was switched to PostgreSQL — already part of the stack for the NPS API.

The swap was surgical thanks to the hexagonal architecture:

```
Before: WeatherProviderClient → [ Use Cases ] → WeatherDataRepository ← ElasticsearchWeatherAdapter
After:                                                                ← PostgresWeatherAdapter
```

No use case, port or controller was changed. The domain remains agnostic of the persistence technology — exactly the benefit hexagonal architecture promises.

| | Elasticsearch | PostgreSQL |
|---|---|---|
| Idle RAM | ~512–700 MB | ~30–50 MB |
| Cloud cost (free tier) | Not viable | Viable |
| Native full-text search | Yes | Not needed here |
| Simple time series | Yes | Yes (indexes + range queries) |

---

## AI Engineering in Development

This project was built with **AI as an engineering tool, not as a loose code generator**. I define the behavior, the architecture decisions and the acceptance criteria. AI agents ([Claude Code](https://claude.com/claude-code)) implement, test and review within those rules. Every change goes through my review before reaching production.

**In short, what this demonstrates:**

- **Specification-driven development** — no behavior change starts with code. Each one is born as a proposal in [OpenSpec](./openspec), with requirements and acceptance scenarios (`WHEN/THEN`, 128 in total). Scenarios become tests before implementation (ATDD). There are currently **13 specified capabilities** in [`openspec/specs`](./openspec/specs).
- **A team of specialized agents** — instead of a generic assistant, [9 agents](./.claude/agents) with defined roles: backend, frontend, infrastructure, testing, code review, architecture and three helpers for mechanical tasks. Each one receives **one task** and only the context it requires.
- **Project knowledge as code** — the rules of each service (hexagonal architecture, error contract, rate limiting, security, deploy) live in small, versioned [skills](./.claude/skills) loaded on demand. The AI follows the same conventions a new engineer on the team would.
- **Quality with fixed steps** — besides the OpenSpec flow, I use quality practices from the BMAD Method: risk-based test plan (P0–P3), adversarial review, edge-case hunting, security checklist, non-functional requirements audit and a requirement → test traceability matrix.
- **Cost and efficiency** — simple tasks (searching code, running tests, git operations) go to smaller, cheaper models. The most capable models are reserved for implementation and architecture decisions. The context loaded per agent was reduced by 40% to 65% with this organization.
- **Security guardrails** — agents do not apply infrastructure changes (`terraform apply/destroy`), do not touch production and do not commit secrets without my explicit confirmation.

**Flow of a change:**

```
Idea → Proposal (OpenSpec: requirements + scenarios + design + tasks)
     → Risk-based test plan
     → Failing acceptance tests (ATDD)
     → Implementation by a specialized agent (one task at a time)
     → Isolated review (bugs, edge cases, security)
     → My review and approval
     → Change archived and spec updated
     → Versioned release and deploy
```

> **For reviewers:** AI speeds up execution, but responsibility for the design, the decisions and what goes to production is mine. The artifacts showing this process are versioned in the repository: [`openspec/`](./openspec), [`.claude/agents/`](./.claude/agents), [`.claude/skills/`](./.claude/skills) and [`CLAUDE.md`](./CLAUDE.md).

---

## How to run

### Prerequisites
- Docker + Docker Compose
- An [OpenWeather API](https://openweathermap.org/api) key (free tier)

### Setup

```bash
cp .env.example .env
# Edit .env: OPENWEATHER_API_KEY, POSTGRES_PASSWORD

make dev
```

`make dev` brings up the stack with the development nginx (`NGINX_CONF=nginx.dev.conf docker compose up --build -d`), which includes the map tile proxy. To check: `curl -s -o /dev/null -w '%{http_code}' http://localhost/nginx-health` should return `200`. On WSL, `localhost:80` may not reach nginx; in that case use the WSL VM's IP address.

### Endpoints after startup

| Service | URL |
|---|---|
| **Frontend** | http://localhost |
| **API Gateway** (via Nginx) | http://localhost/api/* |
| **Nginx health** | http://localhost/nginx-health |
| **Gateway health** | http://localhost/api/health |


---

## Changelog

### v1.4.2 — 2026-12-09
- Faster deploy: the frontend is built on the CI runner and shipped ready to the VM, instead of spending over 30 min in `next build` on the 1/8 OCPU VM

### v1.4.1 — 2026-12-09
- **Incident fix (PM-003):** the v1.4.0 deploy was cancelled halfway and left the APIs down; the deploy now builds every image before swapping containers and gets a 75 min limit
- weather-api forces IPv4 in the JVM: on the VM without an IPv6 route, Netty 4.2 calls to OpenWeather and Open-Meteo hung

### v1.4.0 — 2026-12-08
- **weather-api on Spring Boot 4 / Spring Framework 7:** the 3 critical Spring CVEs left `.trivyignore` and the image passes Trivy with no CRITICAL/HIGH; HTTP clients use Boot's Jackson configuration (tolerant to missing provider fields)
- **Daily Postgres backup live** on OCI Object Storage, with a missing-backup alarm, a restore tested against the real dump and a script test suite in CI
- weather-api: the functional city index (`lower(city), timestamp`) is actually created at startup; history, sensors and calendar now compare the city with the same expression and use the index; startup without DDL errors
- Automated deploy through GitHub Actions is live, with a dedicated restricted key and HTTP and E2E smokes after each release
- Dependabot limited to minor and patch; nps-api tests compatible with the CI's Node 20

### v1.3.0 — 2026-12-08
- **Authenticated admin area:** JWT (HS256) login in the gateway, refresh token in an HttpOnly cookie with rotation and reuse detection; destructive actions moved from the public pages to `/admin`
- **Daily Postgres backup** to OCI Object Storage, with a restore test and runbook
- **Supply chain:** Dependabot, CodeQL and Trivy in CI (blocks CRITICAL/HIGH CVEs that have a fix); gateway and nps-api on Fastify 5, Spring Boot 3.5.16 and images without npm
- **CI/CD on GitHub Actions** with automated deploy to OCI and SHA-pinned actions
- **Tests:** E2E with Playwright and WireMock (plus a production smoke), load testing with k6, Testcontainers with a real Postgres and Pact contracts between frontend, gateway and APIs
- Blameless postmortems (PM-001, PM-002), English README with a demo GIF
- Ampere A1 migration dropped: everything still fits on the 1 GB VM
- Updated PDF résumé behind the landing page button

### v1.2.0 — 2026-12-05
- **OpenWeather key out of the browser:** the frontend no longer calls OpenWeather; geocoding and weather by coordinates go through the weather-api and the map tiles are served by nginx
- The frontend build fails if an `appid` key leaks into the bundle; the key never shows up in the weather-api logs
- Rate limit of 60 req/min per IP on routes that consume the OpenWeather quota; tiles degrade without a key and have a global cap
- Only the gateway's 429 blocks the visitor for 1 h; the gateway returned 500 instead of 429 when the limit was exceeded
- Dashboard resilience: an API failure does not bring down the panel, an error does not hide data already loaded, `global-error` and an error state in the NPS list
- weather-api: idempotent gap-fill, provider timeouts, fail-fast without a key, persistence in UTC and timezone-independent tests
- Unicode search, coordinates in decimal notation, cache without a global lock and a gateway that collapses duplicate slashes
- Automatic Let's Encrypt certificate renewal with nginx reload
- **Infrastructure as code:** OCI network and VM in Terraform (imported without recreation), with budget, weekly disk backup, alarms and a reserved IP
- Hero, footer and SEO aligned with the résumé
- Workflow with OpenSpec specs and per-layer agents

### v1.1.1 — 2026-05-29
- 25 bugs fixed in 3 audit rounds (frontend, gateway, nps-api, weather-api, infra)
- Critical fixes: Unicode slug, float NPS score, test compile error, busybox/awk seed
- weather-api Dockerfile: `dependency:go-offline` → `dependency:resolve` (robust on OCI)
- Logging limits on all containers, OPTIONS excluded from rate limiting, INMET regex

### v1.1.0 — 2026-05-29
- JWT removed — gateway simplified for a public portfolio (rate limiting is enough)
- Gateway architecture documented as extensible to JWT/OAuth2/API Key
- Architecture diagram with orthogonal arrows and responsive mobile layout
- Elasticsearch card added to the services panel with the decision context
- 9 audited bugs fixed: client fallbacks, staleTime, silent errors, CORS, x-forwarded-for
- NPS DELETE fix: UUID → CUID validation
- Bar chart SVG favicon
- CORS origins moved to an environment variable

### v1.0.2 — 2026-05-28
- GitHub and LinkedIn in the Hero section
- Observability button in the Hero section
- Usage gate removed — the modal only shows up on real 429 errors from the API
- Documentation updated (CLAUDE.md, READMEs, architecture.md, agents)
- Elasticsearch references restored in the UI (CalendarHeatmap)

### v1.0.1 — 2026-05-21
- Résumé PDF download in the Hero section
- API rate limits relaxed (500 req/min global, 300 req/min on heavy routes)
- API 429 decoupled from the 1 h usage gate
- Usage gate raised from 10 to 30 minutes
- Sidebar: content fade during the collapse animation
- Fix for centered icons in the collapsed sidebar

### v1.0.0 — 2026-05-21
- Production deploy on Oracle Cloud (OCI) with automatic HTTPS via Let's Encrypt
- Elasticsearch → PostgreSQL migration in the Weather API (hexagonal architecture preserved)
- Weather Dashboard: historical charts, Leaflet map with CartoDB tiles, calendar heatmap
- NPS Dashboard: rating form, distribution chart, response history
- Observability Panel: system metrics, service status, real-time logs
- Usage gate: time-based browsing block with a modal and redirect to NPS
- Responsive sidebar with collapse animation and content fade
- SSH protection with fail2ban on the production VM

---

**Contact:** diogobenicio@hotmail.com | [LinkedIn](https://linkedin.com/in/diogosbenicio)
