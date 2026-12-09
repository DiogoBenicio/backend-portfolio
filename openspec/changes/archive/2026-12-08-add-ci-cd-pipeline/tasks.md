## 1. Preparação (agente: backend)

- [x] 1.1 Formatar `nps-api/src/domain/model/NpsSummary.ts` com Prettier; verificar com `npx prettier --check "src/**/*.{ts,js}"` na nps-api
- [x] 1.2 Versionar os `package-lock.json` (remover do `.gitignore`) para o `npm ci` do CI e builds reproduzíveis; verificar com `npm ci` limpo nos três projetos Node

## 2. Pipeline (agente: deploy)

- [x] 2.1 Criar `scripts/ci/changed-services.sh` (lista de arquivos no stdin → serviços do compose, `ALL` ou vazio); verificar com os casos do cenário (gateway, só docs, compose, frontend)
- [x] 2.2 Criar `.github/workflows/ci.yml` com jobs `gateway-api`, `nps-api`, `frontend`, `weather-api` e `docker-build` (matriz das 4 imagens); verificar com `actionlint`
- [x] 2.3 Adicionar o job `deploy` (needs em todos, só push na `main`, environment `production`, concurrency sem cancelamento, pulo sem secrets, SSH com host key fixado, rebuild seletivo serial, smoke test); verificar com `actionlint`
- [x] 2.4 Aplicar a revisão: marcador `.deployed-sha`, re-run idempotente, `--no-renames`/`quotepath`, `NGINX_CONF` explícito sob `sudo`, reload do nginx, timeouts, secrets por step; verificar com simulação local do script remoto

## 3. Documentação (agente: deploy)

- [x] 3.1 Reescrever o topo do `README.md`: badge do CI, diagrama de arquitetura, decisões técnicas com trade-offs, números (testes, memória, custo) e seção de CI/CD com os secrets necessários

## 4. Ativação (operador)

- [x] 4.0 Na VM: confirmar `/portfolio` limpo e na `main` (`git status`), sem `package-lock.json` não versionados, e `NGINX_CONF=nginx.prod.conf` no `.env`; conferir memória livre e swap (`free -m`) (VM limpa na main, NGINX_CONF=nginx.prod.conf e swap de 2 GB conferidos no deploy da v1.3.0)
- [x] 4.1 Na VM: criar par de chaves dedicado ao deploy e adicionar a pública com `restrict` ao `authorized_keys` do usuário de deploy (chave ed25519 `github-actions-deploy` com `restrict` no authorized_keys do ubuntu)
- [x] 4.2 No GitHub: criar environment `production` com *Deployment branches* = `main` e, nele (não no repositório), os secrets `OCI_SSH_HOST`, `OCI_SSH_USER`, `OCI_SSH_KEY`, `OCI_SSH_KNOWN_HOSTS` (`ssh-keyscan <host>`) e variável `PROD_DOMAIN` (environment `production` restrito à main, 4 secrets OCI_SSH_* e variável PROD_DOMAIN)
- [x] 4.3 Fazer push na `main` e verificar o run verde com o smoke test passando (deploy, smoke HTTP e smoke E2E verdes (run 48194340293, job deploy rerodado em 2026-12-08))
- [ ] 4.4 (Opcional) Branch protection na `main` exigindo o check `CI`

## Pendências no arquivamento (2026-12-08)

A 4.4 (branch protection, opcional) foi consolidada em [`docs/runbooks/pendencias-operador.md`](../../../../docs/runbooks/pendencias-operador.md).
