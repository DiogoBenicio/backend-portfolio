## Why

Não existe pipeline: lint, testes e build só rodam quando alguém lembra, e o deploy na OCI é manual (ssh, `git pull`, rebuild). Uma regressão pode chegar à `main` e à produção sem nenhum check, e o repositório não mostra a quem o avalia que o sistema tem entrega contínua.

## What Changes

- Workflow `CI` no GitHub Actions, em push e pull request para a `main`: lint, Prettier, typecheck e testes do gateway-api, da nps-api e do frontend, `mvn verify` da weather-api e build das quatro imagens Docker (o build do `nginx` já falha se a chave OpenWeather vazar para o bundle).
- Job de deploy no mesmo workflow, só em push na `main` e só depois de todos os checks passarem: entra por SSH na VM, faz `git pull --ff-only` e reconstrói **apenas** os serviços cujos arquivos mudaram, depois roda um smoke test por HTTPS.
- Script `scripts/ci/changed-services.sh`, que mapeia arquivos alterados para serviços do compose e pode ser testado localmente.
- `package-lock.json` passa a ser versionado (hoje está no `.gitignore`): sem lockfile o `npm ci` não roda e cada build resolve versões diferentes.
- Correção de formatação em `nps-api/src/domain/model/NpsSummary.ts`, a única falha do Prettier hoje.
- README com diagrama de arquitetura, decisões técnicas com trade-offs, números e badge do CI.

## Capabilities

### New Capabilities

### Modified Capabilities
- `infrastructure`: integração contínua obrigatória na `main` e deploy automatizado na OCI substituindo o deploy manual.

## Impact

- Novos: `.github/workflows/ci.yml`, `scripts/ci/changed-services.sh`.
- Alterados: `.gitignore`, os três `package-lock.json` (agora versionados), `README.md`, `nps-api/src/domain/model/NpsSummary.ts` (só formatação).
- Configuração no GitHub (feita pelo dono do repositório): secrets `OCI_SSH_HOST`, `OCI_SSH_USER`, `OCI_SSH_KEY`, `OCI_SSH_KNOWN_HOSTS`, variável `PROD_DOMAIN` e environment `production`. Sem eles o deploy é pulado e o CI continua funcionando.
- VM: nenhuma mudança de container ou memória; a chave pública do deploy é adicionada ao `authorized_keys` do usuário de deploy.
- Custo: US$ 0 (Actions é gratuito para repositório público).
