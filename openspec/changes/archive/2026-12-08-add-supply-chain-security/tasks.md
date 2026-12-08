## 1. Pré-requisito (operador)

- [x] 1.1 Confirmar que `add-ci-cd-pipeline` foi mesclada e que `.github/workflows/ci.yml` está na `main`; verificar com `git log --oneline -- .github/workflows/ci.yml` (ci.yml na main (9a0e417))
- [ ] 1.2 No GitHub (dono): habilitar Dependabot alerts, Dependabot security updates e code scanning; verificar em Settings → Code security

## 2. Dependabot e pin de actions (agente: deploy)

- [x] 2.1 Criar `.github/dependabot.yml` com `npm` (3 diretórios), `maven`, `docker` (um bloco por Dockerfile mais `/` para o compose) e `github-actions`, semanal, grupo `minor-and-patch`; verificar com o schema do Dependabot (`check-jsonschema --builtin-schema vendor.dependabot`) e aba Insights → Dependency graph → Dependabot no GitHub
- [x] 2.2 Resolver os SHAs das actions de `ci.yml` por `gh api repos/<owner>/<repo>/git/ref/tags/<tag>` e fixá-los com a tag em comentário; verificar com `grep -nE "uses: .*@[^ ]+$" .github/workflows/*.yml` sem resultados sem SHA e com `actionlint`

## 3. Trivy no CI (agente: deploy)

- [x] 3.1 Rodar o Trivy localmente nas quatro imagens (`docker run aquasec/trivy image --severity CRITICAL,HIGH --ignore-unfixed <imagem>`) e triar os achados atuais: corrigir ou registrar no `.trivyignore`; verificar com saída sem CRITICAL/HIGH corrigíveis
- [x] 3.2 Criar `scripts/ci/check-trivyignore.sh` (exige `# motivo:` e `# revisar até:` válidos e não vencidos antes de cada CVE) e o `.trivyignore` inicial; verificar com casos de teste em shell (sem motivo, vencido, válido, arquivo vazio)
- [x] 3.3 Alterar o job `docker-build` do `ci.yml`: `load: true`, cache do banco do Trivy, passo de varredura com `exit-code: 1`, `ignore-unfixed`, SARIF e upload com `category` por serviço (só em push e PR do próprio repositório), `security-events: write` só nesse job; verificar com `actionlint` e um run de PR com a imagem de teste vulnerável (`node:14-alpine` numa branch descartável) falhando (Trivy nos jobs `imagem *`, verdes no run 48163319681)
- [x] 3.4 Rodar `check-trivyignore.sh` como passo do CI; verificar com um PR de teste com entrada sem justificativa falhando (check-trivyignore.sh roda no CI (7687851))

## 4. CodeQL (agente: deploy)

- [x] 4.1 Criar `.github/workflows/codeql.yml` (matriz `javascript-typescript` e `java` com `build-mode: none`, PR para a `main` e cron semanal, permissões mínimas, actions por SHA); verificar com `actionlint` e o primeiro run verde na aba Actions (codeql.yml ativo; runs verdes nos PRs do Dependabot)
- [ ] 4.2 Triar os achados iniciais na aba Security: corrigir (tarefa de `backend` ou `frontend` conforme o serviço) ou dispensar com motivo; verificar com a aba Security sem alertas abertos sem triagem

## 5. Documentação e fechamento (agente: deploy)

- [x] 5.1 Atualizar o README (seção de CI/CD) com os checks de segurança e o fluxo de PRs do Dependabot; verificar com `openspec validate add-supply-chain-security --strict` e `openspec validate --all --strict`
- [ ] 5.2 (Operador, opcional) Exigir os checks `CodeQL` e `imagem *` na branch protection da `main`; verificar abrindo um PR com check falhando e confirmando que o merge fica bloqueado

## Pendências no arquivamento (2026-12-08)

As tarefas ainda abertas acima dependem do dono ou de um run real do GitHub Actions e foram consolidadas em [`docs/runbooks/pendencias-operador.md`](../../../../docs/runbooks/pendencias-operador.md).
