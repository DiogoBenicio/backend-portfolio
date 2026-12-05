## Context

Quatro serviços com toolchains diferentes (Node 20 com Jest ou Vitest, Java 21 com Maven, Next.js em static export) e deploy manual numa VM OCI de 1 GB, que já constrói as imagens localmente (`docker compose --profile prod up --build -d <serviço>`). Hoje todos os checks passam localmente, exceto um arquivo fora do Prettier.

## Goals / Non-Goals

**Goals:** nenhum merge na `main` sem lint, testes e build verdes; deploy reproduzível, sem passo manual, que reconstrói só o que mudou; prova visível (badge, histórico de runs).
**Non-Goals:** registry de imagens (GHCR) com build fora da VM; testes end-to-end com a stack inteira; aplicar Terraform pelo pipeline; branch protection (configurada pelo dono no GitHub).

## Decisions

- **Um workflow só (`ci.yml`) com jobs paralelos por serviço e `deploy` com `needs` em todos.** Alternativa: workflow de deploy separado com `workflow_run`. Descartada: é mais difícil de ler e de garantir que o deploy usa o mesmo commit testado.
- **Build das imagens no CI, mas o deploy reconstrói na VM.** Mantém o fluxo documentado na spec e não exige registry nem credencial de pull na VM. Trade-off: o build na VM gasta CPU e memória. Mitigação: só os serviços alterados são reconstruídos, um por vez (`COMPOSE_PARALLEL_LIMIT=1`). Migrar para GHCR fica como evolução quando a VM A1 estiver no ar.
- **Base do diff = último deploy bem-sucedido** (`/portfolio/.deployed-sha`, gravado só depois do último `up`). Alternativa: HEAD antes do merge. Descartada na revisão: um build que falhasse nunca seria refeito, porque o HEAD já teria avançado.
- **`NGINX_CONF` passado por `env` dentro do `sudo`**, que descarta variáveis exportadas; senão o nginx seria reconstruído com a config de dev.
- **Reload do nginx** depois de reconstruir uma API, porque o upstream é resolvido só no start.
- **Seleção de serviços por diff (`changed-services.sh`).** `weather-api/`, `nps-api/` e `gateway-api/` mapeiam para o serviço do mesmo nome; `frontend/` e `nginx/` mapeiam para `nginx`; `docker-compose.yml` e `postgres/` significam todos os serviços; docs, `openspec/`, `infra/` e `.github/` não disparam rebuild. O diff usa `--no-renames` (uma pasta movida reconstrói origem e destino) e `core.quotepath=false` (nomes com acento).
- **SSH puro, sem action de terceiros.** A chave fica no secret `OCI_SSH_KEY` e o host key é fixado por `OCI_SSH_KNOWN_HOSTS` (`StrictHostKeyChecking=yes`). Alternativa: `appleboy/ssh-action`. Descartada para não dar o segredo de produção a código de terceiros.
- **Deploy condicionado à existência dos secrets.** Sem `OCI_SSH_KEY` o job termina com aviso em vez de falhar, para forks e para o período antes da configuração.
- **`concurrency: deploy-production` sem cancelamento.** Dois pushes seguidos fazem fila em vez de dois builds simultâneos na VM.
- **Smoke test** em `https://$PROD_DOMAIN/`, `/api/health` e `/api/weather/health`, com até 10 tentativas espaçadas em 15 s; uma falha deixa o run vermelho.
- **Actions oficiais em tag de major** (`actions/checkout@v4`, `setup-node@v4`, `setup-java@v4`) com cache de npm e Maven. `permissions: contents: read` no workflow.

## Risks / Trade-offs

- [Porta 22 aberta para os runners do GitHub, cujo IP muda] → a porta já está aberta (spec "Superfície de rede mínima"); só autenticação por chave e fail2ban continuam valendo. Restringir por IP fica fora de escopo.
- [Chave de deploy com acesso de shell] → usuário e chave dedicados ao deploy, que o dono pode revogar no `authorized_keys`; environment `production` permite exigir aprovação manual.
- [Build na VM de 1 GB pode faltar memória] → rebuild serial e só do que mudou; o smoke test detecta serviço que não voltou.
- [Migração para A1 muda o IP/host] → host, usuário e known_hosts vêm de secrets; basta atualizá-los.
