## Why

As dependências (npm, Maven, imagens base, GitHub Actions) só são atualizadas quando alguém lembra, e nada no pipeline procura vulnerabilidades conhecidas no código ou nas imagens que vão para a produção. Com o CI de `add-ci-cd-pipeline` no ar, é o momento de fechar a cadeia de suprimentos: atualização automática, análise estática e varredura de imagens, tudo visível na aba Security do repositório.

## What Changes

- `.github/dependabot.yml`: ecossistemas `npm` (gateway-api, nps-api, frontend), `maven` (weather-api), `docker` (Dockerfiles dos serviços e imagens do `docker-compose.yml`) e `github-actions`; frequência semanal, com atualizações minor e patch agrupadas num único PR por ecossistema para não inundar de PRs (major continua em PR próprio).
- `.github/workflows/codeql.yml`: CodeQL para `javascript-typescript` e `java`, em pull request para a `main` e uma vez por semana.
- Job `docker-build` do `ci.yml`: depois do build, Trivy escaneia as quatro imagens; o job falha em vulnerabilidade `CRITICAL` ou `HIGH` com correção disponível (`ignore-unfixed`) e envia o SARIF ao code scanning.
- `.trivyignore` versionado, com justificativa e data de revisão por entrada, e `scripts/ci/check-trivyignore.sh` que falha o CI se uma entrada não tiver os dois.
- Todas as actions de `ci.yml` e `codeql.yml` fixadas por SHA de commit, com a tag num comentário; o Dependabot passa a atualizar o SHA.

Fora de escopo: SBOM e assinatura de imagens (cosign), registry de imagens, varredura contínua da imagem em execução na VM, scanner de segredos (secret scanning do GitHub é configuração do dono, sem código), correção em si das vulnerabilidades que forem achadas (cada achado vira PR ou entrada justificada no `.trivyignore`).

Serviços afetados: nenhum em runtime (nginx, frontend, gateway-api, nps-api, weather-api e postgres não mudam); só CI e repositório.

## Capabilities

### New Capabilities

### Modified Capabilities
- `infrastructure`: atualização automática de dependências, análise estática, varredura de imagens no CI e actions fixadas por SHA.

## Impact

- Novos: `.github/dependabot.yml`, `.github/workflows/codeql.yml`, `.trivyignore`, `scripts/ci/check-trivyignore.sh`.
- Alterado: `.github/workflows/ci.yml` (permissões `security-events: write` só no job de build, `load: true` no build das imagens, passo do Trivy, SHAs).
- Dependência: `add-ci-cd-pipeline` (cria o `ci.yml`). Implementar depois do merge dela.
- GitHub (dono do repositório): habilitar Dependabot alerts/security updates e code scanning (gratuito em repositório público).
- VM: nenhuma mudança de container ou memória.
- Custo: US$ 0.
