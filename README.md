# Backend Portfolio — Diogo Silveira Benício

[English](README.en.md) | Português

> Full Stack Engineer | Node.js • React • Java • PostgreSQL | Cloud & Data Platforms

Portfólio técnico com 5 microsserviços interconectados demonstrando arquitetura hexagonal, SOA, segurança em camadas e infraestrutura containerizada. Deploy em produção na Oracle Cloud (OCI) com HTTPS via Let's Encrypt.

[![Version](https://img.shields.io/badge/version-v1.4.2-blue?style=flat-square)](https://github.com/DiogoBenicio/backend-portfolio/releases/tag/v1.4.2)
[![Live](https://img.shields.io/badge/live-diogoportfolio.opiniaolivre.com-green?style=flat-square)](https://diogoportfolio.opiniaolivre.com)
[![CI](https://github.com/DiogoBenicio/backend-portfolio/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/DiogoBenicio/backend-portfolio/actions/workflows/ci.yml)

![Demonstração: navegação pelo site em produção (clima, mapa, NPS e observabilidade) e um run do CI no GitHub Actions](docs/assets/demo.gif)

---

## O que este projeto demonstra

| | |
|---|---|
| **Sistema completo em produção** | Frontend, gateway, duas APIs e banco rodando na Oracle Cloud com domínio próprio, HTTPS e renovação automática de certificado |
| **Entrega contínua** | Todo pull request e todo push na `main` passam por lint, testes e build das imagens no GitHub Actions; a `main` faz deploy sozinha na VM, reconstrói só os serviços alterados e valida com smoke test |
| **Infraestrutura como código** | Rede, VM, budget, backup e alarmes da OCI em Terraform, importados do ambiente real sem recriar nada |
| **Arquitetura que aguenta mudança** | Hexagonal em Java e em Node: a troca de Elasticsearch por PostgreSQL não tocou em nenhum caso de uso |
| **Segurança em camadas** | Nginx como única entrada web (80 → 443), TLS 1.2/1.3, CSP, rate limit por rota, fail2ban, chave da OpenWeather só no backend (o build falha se ela vazar para o bundle) |
| **Processo de engenharia** | Comportamento descrito em specs versionadas (OpenSpec), com cenários como critério de aceite e changelog por release |
| **Post-mortems blameless** | Incidentes de produção registrados com linha do tempo verificável no git e ações rastreáveis: [gateway devolvendo 500 no lugar de 429 e chave da OpenWeather exposta](docs/postmortems/README.md) |

### Em números

| Métrica | Valor |
|---|---|
| Testes automatizados | **383** na v1.2.0 (150 JUnit · 73 Jest · 67 + 93 Vitest), todos rodando no CI |
| Portas abertas na internet | **3**: 443, 80 (só redireciona para 443) e 22 (só chave, com fail2ban); banco e APIs sem porta publicada |
| Limites de memória dos containers | **900 MB** nos 4 serviços com limite (postgres 256 · weather 420 · nps 128 · gateway 96); nginx sem limite, poucos MB |
| Custo mensal de infraestrutura | **US$ 0**, com alerta de budget acima de US$ 1 |
| Linguagens em produção | Java 21 · TypeScript (Node 20 e Next.js 14) |
| Desempenho (k6, medido localmente) | p95 de **~7 ms** em leitura com cache e banco a 6 req/s, 0% de erro; rate limit comprovado (429 na 501ª requisição e na 61ª de geocoding). Máquina de desenvolvimento, não a VM: [metodologia e números](docs/performance.md) |

---

## Por onde começar

Cinco arquivos para entender a arquitetura em cinco minutos, nesta ordem:

| # | Arquivo | O que demonstra | O que procurar |
|---|---|---|---|
| 1 | [`docker-compose.yml`](docker-compose.yml) | A topologia inteira: os 5 serviços (mais certbot e seeds) numa rede interna, com só o nginx exposto à internet | Os `mem_limit` que fazem tudo caber em 1 GB e os healthchecks que ordenam a subida |
| 2 | [`nginx/nginx.prod.conf`](nginx/nginx.prod.conf) | A única entrada web: TLS, cabeçalhos de segurança e proxy para o gateway | O redirect 80 → 443, a inclusão dos cabeçalhos de segurança (CSP em `security-headers.conf`) e o proxy de tiles do mapa, que mantém a chave da OpenWeather no servidor |
| 3 | [`gateway-api/src/config/routeConfig.ts`](gateway-api/src/config/routeConfig.ts) | A reescrita que liga as rotas públicas `/api/*` aos serviços internos | Como cada prefixo vira um upstream e um caminho interno, num só lugar |
| 4 | [`WeatherDataRepository.java`](weather-api/src/main/java/com/portfolio/weatherapi/domain/port/out/WeatherDataRepository.java) com [`PostgresWeatherAdapter.java`](weather-api/src/main/java/com/portfolio/weatherapi/adapter/out/postgres/PostgresWeatherAdapter.java) | A arquitetura hexagonal na prática: a porta de saída e o adapter que substituiu o Elasticsearch | A porta sem nenhuma dependência de framework e o adapter como único lugar que conhece o PostgreSQL |
| 5 | [`.github/workflows/ci.yml`](.github/workflows/ci.yml) | A entrega contínua: lint, testes, build e varredura das imagens, deploy na VM | O gate do Trivy, o rebuild seletivo e o smoke test depois do deploy |

O comportamento de cada serviço está especificado em [`openspec/specs/`](openspec/specs). Para rodar tudo localmente: `cp .env.example .env && make dev` (detalhes em [Como Executar](#como-executar)).

---

## Stack

### Infraestrutura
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

## Projetos

| Projeto | Stack |
|---|---|
| [nginx](./nginx) | Nginx 1.27 |
| [gateway-api](./gateway-api) | Node.js 20 + Fastify + Rate Limiting |
| [weather-api](./weather-api) | Java 21 + Spring Boot 3.3 + PostgreSQL |
| [nps-api](./nps-api) | Node.js 20 + Fastify + Prisma + PostgreSQL 15 |
| [frontend](./frontend) | Next.js 14 + shadcn/ui + Tailwind |

---

## Arquitetura de Segurança

```
Internet
   ↓
Nginx (HTTPS/TLS) ──── único ponto de entrada ────────────────
   │   • TLS 1.2/1.3 + Let's Encrypt
   │   • HSTS, CSP, X-Frame-Options, X-Content-Type-Options
   │   • HTTP → HTTPS redirect
   │
   ├── /          → Next.js Frontend (static files)
   │
   └── /api/*     → API Gateway
                       │
                       ├── Rate limiting (500 req/min por IP)
                       ├── CORS controlado por origem
                       ├── Request logging estruturado
                       ├── Auth do admin: JWT (HS256, 15 min) + refresh em cookie HttpOnly
                       │   (escrita/custo protegidos; só POST /api/nps/responses e GETs são públicos)
                       │
                       ├── /api/weather/* → Weather API
                       │                        └── PostgreSQL
                       └── /api/nps/*    → NPS API
                                                └── PostgreSQL
```

**Superfície de ataque:** antes 5 portas expostas → agora **1 porta** (Nginx)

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
        wa[weather-api<br/>mvn verify · ITs com PostgreSQL real]
        ct[contrato<br/>Pact: consumidor → provedores + gateway]
        img[build das 4 imagens Docker<br/>+ checagem de chave vazada<br/>+ Trivy CRITICAL/HIGH]
        e2e[e2e<br/>Playwright · stack real + WireMock]
    end
    dev --> codeql[CodeQL<br/>JS/TS · Java]
    ci -->|só na main e com tudo verde| deploy
    subgraph deploy [Job deploy]
        direction TB
        ssh[SSH com host key fixado] --> pull[git merge --ff-only do commit testado]
        pull --> diff[changed-services.sh<br/>diff → serviços]
        diff --> build[docker compose up --build<br/>um serviço por vez + reload do nginx]
        build --> smoke[smoke test HTTPS<br/>/ · /api/health · /api/weather/health]
        smoke --> e2es[smoke E2E @smoke<br/>somente leitura]
    end
    deploy --> oci[(VM OCI)]
```

- **Integração e contrato:** weather-api e nps-api testam a persistência contra um PostgreSQL 15 real (Testcontainers); o frontend gera pacts em [`contracts/pacts`](./contracts) e as APIs os verificam, com o `PATH_REWRITES` do gateway amarrado por teste.
- **Rebuild seletivo:** `scripts/ci/changed-services.sh` transforma o diff em serviços do compose. Mudou `gateway-api/` → só o gateway; mudou `frontend/` ou `nginx/` → só o nginx; mudou `docker-compose.yml` → tudo; mudou só docs → nada.
- **Um deploy por vez:** `concurrency` sem cancelamento, porque dois builds simultâneos não cabem na VM de 1 GB.
- **Deploy que falhou é refeito:** a base do diff é o último commit implantado com sucesso (`.deployed-sha` na VM), não o último `git pull`. Re-executar um run antigo não faz nada.
- **Falha fechada:** checkout da VM fora da `main` ou com alteração local interrompe o deploy antes de qualquer build.
- **Sem action de terceiros com o segredo de produção:** SSH puro, chave e `known_hosts` vindos de secrets.
- **Seguro para forks:** sem os secrets, o deploy é pulado com aviso e o CI continua valendo.

Para ativar o deploy: environment `production` com *Deployment branches* restrito à `main`, e nele (não no repositório) os secrets `OCI_SSH_HOST`, `OCI_SSH_USER`, `OCI_SSH_KEY`, `OCI_SSH_KNOWN_HOSTS` (saída de `ssh-keyscan <host>`) e a variável `PROD_DOMAIN`. Usar uma chave dedicada ao deploy, com `restrict` no `authorized_keys`.

### Segurança da cadeia de suprimentos

- **Trivy nas imagens:** cada uma das 4 imagens é varrida no job `docker-build`; o CI falha em vulnerabilidade CRITICAL ou HIGH que já tenha correção (as sem correção não bloqueiam). O resultado vai em SARIF para a aba Security em push e em PR do próprio repositório.
- **Exceções com prazo:** CVE aceita fica no `.trivyignore` com `motivo` e `revisar até`; `scripts/ci/check-trivyignore.sh` falha o CI se faltar justificativa ou se a data vencer.
- **CodeQL:** workflow próprio (`codeql.yml`) analisa JavaScript/TypeScript e Java em todo PR para a `main` e toda segunda-feira, pegando falhas novas em código antigo. Roda separado do CI, então o deploy não espera por ele.
- **Dependabot:** toda segunda às 08:00 (America/Sao_Paulo) abre PRs para npm (gateway, nps e frontend), Maven, imagens base dos Dockerfiles e do compose e GitHub Actions. Minor e patch vêm agrupados num PR por ecossistema e diretório; major vem em PR próprio. Cada PR passa pelo CI inteiro, inclusive o Trivy, e só é mesclado se tudo continuar verde.
- **Actions fixadas por SHA:** todo `uses:` aponta para o commit completo, com a tag em comentário (`@<sha> # v4.4.0`). Uma tag reescrita no repositório da action não muda o que roda no pipeline que tem a chave SSH de produção; o Dependabot atualiza SHA e comentário juntos.

### Testes E2E

- **Pacote `e2e/`:** Playwright (Chromium) acessa o site só pela origem do Nginx, exercitando browser → Nginx → gateway → API → banco: buscar cidade e ver o clima atual, enviar avaliação NPS e vê-la na lista e no resumo, falha de API num bloco sem derrubar o painel e o fluxo admin.
- **Sem segredo e sem rede externa no CI:** o job `e2e` sobe a stack com `docker-compose.e2e.yml`, que troca a OpenWeather por um WireMock em container (só no CI) e usa chave fictícia e credenciais de admin descartáveis. O browser aborta qualquer origem diferente da aplicação.
- **Falhou, deixa rastro:** trace, vídeo, screenshots, relatório HTML e logs dos containers viram artefatos; o job entra no `needs` do deploy.
- **Smoke de produção somente leitura:** depois do smoke HTTP, o deploy roda a suíte `@smoke` com bloqueio de escrita (só `GET`/`HEAD`/`OPTIONS`; um `POST` derruba o teste) e sem abrir endpoints que gravam dados. Uso local: [`e2e/README.md`](e2e/README.md).

---

## Decisões técnicas e trade-offs

| Decisão | Por quê | Custo aceito |
|---|---|---|
| Nginx como único entry point, frontend em static export | Uma porta exposta, TLS e CSP num lugar só, sem runtime Node para o frontend | Sem SSR; dados sempre buscados no cliente |
| Gateway próprio em Fastify em vez de só Nginx | Rate limit por rota, CORS, sanitização de erros dos upstreams e ponto único para autenticação futura | Mais um salto de rede e mais um serviço para manter |
| Hexagonal nas APIs | Domínio sem framework; trocar banco ou provedor de clima é trocar um adapter | Mais arquivos e interfaces do que um CRUD direto |
| PostgreSQL compartilhado no lugar do Elasticsearch | ~40 MB contra ~600 MB em idle; viabiliza o free tier | Sem busca full-text nativa (não usada aqui) |
| ID determinístico `{cidade}-{AAAA-MM-DD-HH}` nas leituras de clima | Gravar a mesma hora duas vezes é idempotente, sem duplicatas | Granularidade fixa de uma hora |
| Build das imagens na VM no deploy, sem registry | Sem credencial de registry na VM e o mesmo fluxo do deploy manual | O build disputa memória com a produção; o rebuild seletivo e serial reduz, mas não elimina, o pico. Próximo passo: publicar as imagens no GHCR pelo CI e a VM só fazer pull |
| Terraform por import do ambiente existente | Trazer a produção para o código sem downtime nem recriação | Recursos com `prevent_destroy` e `ignore_changes` exigem mudança explícita para evoluir |

---

## Arquiteturas por Projeto

**Weather API & NPS API** — Arquitetura Hexagonal (Ports & Adapters):
- `domain/` — entidades e lógica de negócio puros, zero dependência de framework
- `domain/port/in/` — casos de uso (interfaces driving)
- `domain/port/out/` — portas de saída (interfaces driven)
- `adapter/in/` — controllers REST
- `adapter/out/` — repositórios e clientes externos

**Gateway API** — Arquitetura em Camadas SOA:
- `config/` — configuração estática (env, upstreams, rewrite rules)
- `services/` — ProxyService (HTTP proxy com timeout e error mapping)
- `middleware/` — requestLogger (log estruturado), extensível para auth
- `routes/` — proxyRoutes (`/api/weather/*`, `/api/nps/*`), metricsRoutes

---

## Decisão de Arquitetura: PostgreSQL no lugar do Elasticsearch

A Weather API foi projetada originalmente com **Elasticsearch 8** como banco de persistência histórica — uma escolha técnica válida para buscas full-text e agregações em séries temporais. O Elasticsearch aparece nos badges, no diagrama de arquitetura e na documentação dos serviços porque **faz parte do portfólio como escolha de design**.

Na prática, porém, o Elasticsearch consome ~512–700 MB de heap sozinho, inviabilizando o deploy em qualquer instância cloud de free tier (geralmente 1 GB de RAM total). Para que o portfólio pudesse rodar em produção sem custo, o **adapter de saída** foi trocado para PostgreSQL — que já existe na stack para o NPS API.

A troca foi cirúrgica graças à arquitetura hexagonal:

```
Antes: WeatherProviderClient → [ Use Cases ] → WeatherDataRepository ← ElasticsearchWeatherAdapter
Depois:                                                               ← PostgresWeatherAdapter
```

Nenhum use case, porta ou controller foi alterado. O domínio permanece agnóstico à tecnologia de persistência — exatamente o benefício que a arquitetura hexagonal promete.

| | Elasticsearch | PostgreSQL |
|---|---|---|
| RAM em idle | ~512–700 MB | ~30–50 MB |
| Custo cloud (free tier) | Inviável | Viável |
| Busca full-text nativa | Sim | Não necessário aqui |
| Séries temporais simples | Sim | Sim (índices + range queries) |

---

## Engenharia de IA no Desenvolvimento

Este projeto foi desenvolvido com **IA como ferramenta de engenharia, não como gerador de código solto**. Eu defino o comportamento, as decisões de arquitetura e os critérios de aceite. Agentes de IA ([Claude Code](https://claude.com/claude-code)) implementam, testam e revisam dentro dessas regras. Toda mudança passa pela minha revisão antes de ir para produção.

**Em resumo, o que isso demonstra:**

- **Desenvolvimento guiado por especificação** — nenhuma mudança de comportamento começa pelo código. Cada uma nasce como proposta no [OpenSpec](./openspec), com requisitos e cenários de aceite (`WHEN/THEN`, 128 ao todo). Os cenários viram testes antes da implementação (ATDD). Hoje são **13 capabilities especificadas** em [`openspec/specs`](./openspec/specs).
- **Time de agentes especializados** — em vez de um assistente genérico, [9 agentes](./.claude/agents) com papéis definidos: backend, frontend, infraestrutura, testes, revisão de código, arquitetura e três auxiliares para tarefas mecânicas. Cada um recebe **uma tarefa** e só o contexto que ela exige.
- **Conhecimento do projeto como código** — as regras de cada serviço (arquitetura hexagonal, contrato de erro, rate limit, segurança, deploy) estão em [skills](./.claude/skills) pequenas e versionadas, carregadas sob demanda. A IA segue as mesmas convenções que um engenheiro novo no time seguiria.
- **Qualidade com etapas fixas** — além do fluxo do OpenSpec, uso práticas de qualidade do BMAD Method: plano de testes por risco (P0–P3), revisão adversarial, caça de casos de borda, checklist de segurança, auditoria de requisitos não funcionais e matriz de rastreabilidade requisito → teste.
- **Custo e eficiência** — tarefas simples (buscar código, rodar testes, operações git) vão para modelos menores e mais baratos. Os modelos mais capazes ficam para implementação e decisões de arquitetura. O contexto carregado por agente foi reduzido entre 40% e 65% com essa organização.
- **Guardrails de segurança** — agentes não aplicam mudanças de infraestrutura (`terraform apply/destroy`), não mexem em produção e não fazem commit de segredos sem confirmação explícita minha.

**Fluxo de uma mudança:**

```
Ideia → Proposta (OpenSpec: requisitos + cenários + design + tarefas)
      → Plano de testes por risco
      → Testes de aceite falhando (ATDD)
      → Implementação por agente especializado (uma tarefa por vez)
      → Revisão isolada (bugs, casos de borda, segurança)
      → Minha revisão e aprovação
      → Arquivamento da change e atualização da spec
      → Release versionada e deploy
```

> **Para quem avalia:** a IA acelera a execução, mas a responsabilidade pelo design, pelas decisões e pelo que vai para produção é minha. Os artefatos que mostram esse processo estão versionados no repositório: [`openspec/`](./openspec), [`.claude/agents/`](./.claude/agents), [`.claude/skills/`](./.claude/skills) e [`CLAUDE.md`](./CLAUDE.md).

---

## Como Executar

### Pré-requisitos
- Docker + Docker Compose
- Chave da [OpenWeather API](https://openweathermap.org/api) (free tier)

### Setup

```bash
cp .env.example .env
# Edite .env: OPENWEATHER_API_KEY, POSTGRES_PASSWORD

make dev
```

`make dev` sobe a stack com o nginx de desenvolvimento (`NGINX_CONF=nginx.dev.conf docker compose up --build -d`), que inclui o proxy dos tiles do mapa. Para conferir: `curl -s -o /dev/null -w '%{http_code}' http://localhost/nginx-health` deve responder `200`. No WSL, `localhost:80` pode não alcançar o nginx; nesse caso use o IP da VM do WSL.

### Acessos após subir

| Serviço | URL |
|---|---|
| **Frontend** | http://localhost |
| **API Gateway** (via Nginx) | http://localhost/api/* |
| **Health Nginx** | http://localhost/nginx-health |
| **Health Gateway** | http://localhost/api/health |


---

## Changelog

### v1.4.2 — 2026-12-09
- Deploy mais rápido: o frontend é compilado no runner do CI e enviado pronto para a VM, em vez de levar mais de 30 min no `next build` da VM de 1/8 OCPU

### v1.4.1 — 2026-12-09
- **Correção de incidente (PM-003):** o deploy da v1.4.0 foi cancelado no meio e deixou as APIs fora do ar; o deploy passa a construir todas as imagens antes de trocar os containers e ganha limite de 75 min
- weather-api força IPv4 na JVM: na VM sem rota IPv6, as chamadas à OpenWeather e à Open-Meteo do Netty 4.2 ficavam penduradas

### v1.4.0 — 2026-12-08
- **weather-api no Spring Boot 4 / Spring Framework 7:** as 3 CVEs críticas do Spring saíram do `.trivyignore` e a imagem passa no Trivy sem CRITICAL/HIGH; clientes HTTP usam a configuração Jackson do Boot (tolerante a campos ausentes dos provedores)
- **Backup diário do Postgres ativo** no Object Storage da OCI, com alarme de backup ausente, restauração testada com o dump real e suíte de testes dos scripts no CI
- weather-api: índice funcional de cidade (`lower(city), timestamp`) criado de verdade na subida; histórico, sensores e calendário passam a comparar a cidade com a mesma expressão e usam o índice; boot sem erro de DDL
- Deploy automático pelo GitHub Actions ativo, com chave dedicada e restrita e smokes HTTP e E2E após cada publicação
- Dependabot limitado a minor e patch; testes da nps-api compatíveis com o Node 20 do CI

### v1.3.0 — 2026-12-08
- **Área administrativa autenticada:** login com JWT (HS256) no gateway, refresh token em cookie HttpOnly com rotação e detecção de reuso; ações destrutivas saíram das páginas públicas e foram para `/admin`
- **Backup diário do Postgres** no Object Storage da OCI, com teste de restauração e runbook
- **Supply chain:** Dependabot, CodeQL e Trivy no CI (bloqueia CVE CRITICAL/HIGH com correção); gateway e nps-api em Fastify 5, Spring Boot 3.5.16 e imagens sem npm
- **CI/CD no GitHub Actions** com deploy automatizado na OCI e actions fixadas por SHA
- **Testes:** E2E com Playwright e WireMock (mais smoke em produção), carga com k6, Testcontainers com Postgres real e contratos Pact entre frontend, gateway e APIs
- Post-mortems blameless (PM-001, PM-002), README em inglês com GIF de demonstração
- Migração para Ampere A1 abandonada: tudo segue cabendo na VM de 1 GB
- Currículo em PDF atualizado no botão da landing

### v1.2.0 — 2026-12-05
- **Chave da OpenWeather fora do browser:** o frontend não chama mais a OpenWeather; geocoding e clima por coordenadas passam pela weather-api e os tiles do mapa são servidos pelo nginx
- Build do frontend falha se uma chave `appid` vazar para o bundle; a chave nunca aparece nos logs da weather-api
- Rate limit de 60 req/min por IP nas rotas que consomem a cota da OpenWeather; tiles degradam sem chave e têm teto global
- Só o 429 do gateway bloqueia o visitante por 1 h; gateway devolvia 500 em vez de 429 quando o limite estourava
- Resiliência do dashboard: falha de API não derruba o painel, erro não esconde dado já carregado, `global-error` e erro na lista do NPS
- weather-api: gap-fill idempotente, timeouts de provedor, fail-fast sem chave, persistência em UTC e testes independentes do fuso
- Busca Unicode, coordenadas em notação decimal, cache sem trava global e gateway que colapsa barras duplicadas
- Renovação automática do certificado Let's Encrypt com reload do nginx
- **Infraestrutura como código:** rede e VM da OCI em Terraform (importadas sem recriação), com budget, backup semanal do disco, alarmes e IP reservado
- Hero, footer e SEO alinhados ao currículo
- Fluxo de trabalho com specs do OpenSpec e agentes por camada

### v1.1.1 — 2026-05-29
- 25 bugs corrigidos em 3 rodadas de auditoria (frontend, gateway, nps-api, weather-api, infra)
- Correções críticas: slug Unicode, score NPS float, test compile error, seed busybox/awk
- weather-api Dockerfile: `dependency:go-offline` → `dependency:resolve` (robusto em OCI)
- Logging limits em todos os containers, rate limit OPTIONS excluído, regex INMET

### v1.1.0 — 2026-05-29
- Remoção do JWT — gateway simplificado para portfólio público (rate limit suficiente)
- Arquitetura do gateway documentada como extensível para JWT/OAuth2/API Key
- Diagrama de arquitetura com setas ortogonais e layout mobile responsivo
- Card do Elasticsearch adicionado ao painel de serviços com contexto da decisão
- Correção de 9 bugs auditados: fallbacks de cliente, staleTime, erros silenciosos, CORS, x-forwarded-for
- Fix DELETE NPS: validação UUID → CUID
- Favicon SVG de gráfico de barras
- CORS origins movidas para variável de ambiente

### v1.0.2 — 2026-05-28
- GitHub e LinkedIn na Hero section
- Botão Observabilidade na Hero section
- Usage gate removido — modal só aparece em erros 429 reais da API
- Documentação atualizada (CLAUDE.md, READMEs, architecture.md, agents)
- Referências a Elasticsearch restauradas na UI (CalendarHeatmap)

### v1.0.1 — 2026-05-21
- Download de Currículo PDF na Hero section
- Rate limits da API afrouxados (500 req/min global, 300 req/min rotas pesadas)
- 429 da API desacoplado do usage gate de 1h
- Usage gate aumentado de 10 para 30 minutos
- Sidebar: fade de conteúdo durante animação de colapso
- Correção de ícones centralizados no sidebar colapsado

### v1.0.0 — 2026-05-21
- Deploy em produção na Oracle Cloud (OCI) com HTTPS automático via Let's Encrypt
- Migração Elasticsearch → PostgreSQL na Weather API (arquitetura hexagonal preservada)
- Dashboard de Clima: gráficos históricos, mapa Leaflet com tiles CartoDB, calendário heatmap
- Dashboard NPS: formulário de avaliação, gráfico de distribuição, histórico de respostas
- Painel de Observabilidade: métricas de sistema, status dos serviços, logs em tempo real
- Usage gate: bloqueio por tempo de navegação com modal e redirecionamento para NPS
- Sidebar responsivo com animação de colapso e fade de conteúdo
- Proteção SSH com fail2ban na VM de produção

---

**Contato:** diogobenicio@hotmail.com | [LinkedIn](https://linkedin.com/in/diogosbenicio)
