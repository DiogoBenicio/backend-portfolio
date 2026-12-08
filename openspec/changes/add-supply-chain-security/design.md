## Context

O `ci.yml` (change `add-ci-cd-pipeline`) já constrói as quatro imagens com `docker/build-push-action` e `push: false`, e usa actions por tag de major. Os lockfiles do npm passaram a ser versionados naquela change, o que habilita o Dependabot. O repositório é público, então Dependabot, CodeQL e code scanning são gratuitos. Nada disso roda na VM de produção.

## Goals / Non-Goals

**Goals:** PRs de atualização com custo de revisão baixo; achados de segurança visíveis na aba Security; imagem com vulnerabilidade corrigível não chega ao deploy; actions imutáveis.
**Non-Goals:** SBOM, assinatura de imagem, registry, varredura da VM em execução, correção em massa dos achados iniciais.

## Decisions

### D1. Dependabot semanal com grupos minor+patch por ecossistema
Um grupo `minor-and-patch` por entrada (`npm` por diretório, `maven`, `docker`, `github-actions`), segunda-feira de manhã (`America/Sao_Paulo`), `open-pull-requests-limit` baixo (5). Major fica fora do grupo e gera PR próprio, porque costuma quebrar. Para `docker`, um bloco por Dockerfile (`weather-api`, `nps-api`, `gateway-api`, `nginx`, e `frontend` enquanto o `frontend/Dockerfile` existir) mais `/` para as imagens do `docker-compose.yml`. Alternativas descartadas: diário (ruído sem ganho para um repositório de portfólio) e um PR por dependência (inunda). Consequência: cada PR passa pelo CI inteiro, então o grupo só é mesclado se tudo continuar verde.

### D2. CodeQL em workflow próprio
`codeql.yml` com matriz `javascript-typescript` e `java`, gatilhos `pull_request` para a `main` e `schedule` semanal (a análise semanal pega CVEs novos em código antigo). Java com `build-mode: none`, para não repetir o `mvn verify` e caber nos minutos do runner. `permissions: security-events: write` só no job. Alternativa descartada: colocar no `ci.yml`: o CodeQL é lento e o deploy não precisa esperar por ele; como check separado ele pode ser exigido via branch protection se o dono quiser.

### D3. Trivy no job `docker-build`, imagem local
O build passa a usar `load: true` para a imagem existir no daemon do runner; depois roda `aquasecurity/trivy-action` com `image-ref` da imagem local, `severity: CRITICAL,HIGH`, `ignore-unfixed: true`, `exit-code: 1` e `vuln-type: os,library`. Um segundo passo (sempre executado) gera SARIF e o envia com `github/codeql-action/upload-sarif`, com `category: trivy-<serviço>`. O upload só roda em push e em PR do próprio repositório: PR de fork tem token somente leitura. Os bancos do Trivy são cacheados com `actions/cache` para evitar o limite de pulls do registry de bancos. Alternativas descartadas: Grype (menos integrado ao code scanning) e escanear só o Dockerfile (`config`), que não vê o conteúdo da imagem. Consequência: uma CVE nova na imagem base pode deixar a `main` vermelha sem mudança de código; a resposta é o PR do Dependabot ou uma entrada justificada.

### D4. `.trivyignore` com justificativa e prazo obrigatórios
Cada entrada vem precedida de comentário `# motivo: ... | revisar até: AAAA-MM-DD`. `check-trivyignore.sh` roda no CI e falha se houver CVE sem esse comentário ou com data vencida. Alternativa descartada: ignorar por política no `trivy.yaml` sem prazo, porque exceções esquecidas viram dívida invisível.

### D5. Actions fixadas por SHA
`uses: owner/action@<sha40> # v4.x.y`. O Dependabot (`github-actions`) entende o padrão e atualiza SHA e comentário juntos. Os SHAs são resolvidos na implementação a partir da tag (`gh api repos/<owner>/<repo>/git/ref/tags/<tag>`), nunca copiados de memória. Alternativa descartada: manter tag de major (`@v4`), que é mutável e permite que um comprometimento do mantenedor rode código novo no pipeline que tem o segredo de SSH de produção.

### D6. Só amd64
O runner constrói `linux/amd64`, a mesma arquitetura da VM E2.1.Micro de produção. Não há imagem arm64 para varrer.

## Impacto na VM

Nenhum container novo e nenhuma mudança de memória: o total dos limites continua em 900 MB (postgres 256, weather-api 420, nps-api 128, gateway-api 96). Tudo roda no GitHub Actions.

## Risks / Trade-offs

- [Primeiro scan pode encontrar CRITICAL/HIGH já existentes e bloquear o CI] → a tarefa 3.1 faz a triagem dos achados antes de ligar `exit-code: 1`; os sem correção ficam de fora por `ignore-unfixed`, os demais viram PR ou entrada justificada.
- [Ruído de falso positivo do CodeQL] → triar no primeiro run e dispensar com motivo na aba Security; não falha o CI por padrão.
- [Minutos de Actions] → gratuitos em repositório público; o cache do banco do Trivy reduz o tempo.
- [PRs do Dependabot não recebem secrets] → o deploy só roda em push na `main`, então não é afetado.

## Open Questions

- Exigir CodeQL e Trivy como checks obrigatórios na branch protection? Decisão do dono; a change só garante que os checks existem.
