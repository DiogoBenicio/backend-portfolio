## ADDED Requirements

### Requirement: Integração contínua
Todo push e pull request para a `main` SHALL executar o workflow `CI` do GitHub Actions com lint, verificação do Prettier e testes do gateway-api, da nps-api e do frontend, typecheck do frontend, `mvn verify` da weather-api e build das imagens Docker de `weather-api`, `nps-api`, `gateway-api` e `nginx`. Qualquer etapa com falha SHALL deixar o run vermelho.

#### Scenario: Teste quebrado em pull request
- **WHEN** um pull request para a `main` altera a nps-api e um teste da nps-api falha
- **THEN** o run do `CI` termina com falha e o job de deploy não executa

#### Scenario: Chave vazando para o bundle
- **WHEN** um commit faz uma chave `appid=<32 hex>` aparecer no build do frontend
- **THEN** o build da imagem `nginx` falha no CI

### Requirement: Deploy automatizado
O job `deploy` do workflow `CI` SHALL rodar apenas em push na `main`, depois de todos os checks passarem, e nunca em paralelo com outro deploy. Ele SHALL entrar na VM por SSH com chave e host key vindos de secrets do environment `production`, avançar o checkout por fast-forward até o commit testado, reconstruir um por vez os serviços alterados desde o último deploy bem-sucedido e validar o site por HTTPS.

#### Scenario: Mudança só de documentação
- **WHEN** um push na `main` altera apenas `README.md` e arquivos de `openspec/`
- **THEN** o job de deploy atualiza o checkout na VM sem reconstruir nenhum serviço

#### Scenario: Mudança no compose
- **WHEN** um push altera `docker-compose.yml`
- **THEN** todos os serviços são reconstruídos

#### Scenario: Build falha no meio do deploy
- **WHEN** o rebuild da `nps-api` falha e o push seguinte altera só o `README.md`
- **THEN** o deploy seguinte reconstrói a `nps-api`, porque a base do diff continua sendo o último deploy bem-sucedido

#### Scenario: Re-run de um commit antigo
- **WHEN** alguém reexecuta o run de um commit que já está contido no deploy atual
- **THEN** o deploy termina sem reconstruir nada

#### Scenario: Checkout sujo na VM
- **WHEN** `/portfolio` está fora da `main` ou tem arquivo versionado alterado
- **THEN** o deploy falha antes de qualquer build, com a causa no log

#### Scenario: Smoke test falha
- **WHEN** `/api/health` não responde 200 em até 10 tentativas depois do rebuild
- **THEN** o run termina com falha

### Requirement: Configuração do deploy
Sem nenhum dos secrets de SSH e sem a variável `PROD_DOMAIN`, as etapas de deploy SHALL ser puladas com aviso, sem falhar o run. No repositório oficial, configuração parcial SHALL falhar o run.

#### Scenario: Fork sem secrets
- **WHEN** o workflow roda num fork sem nenhum secret `OCI_SSH_*`
- **THEN** o deploy é pulado com aviso e o run não falha por isso

#### Scenario: Secret faltando no repositório oficial
- **WHEN** `OCI_SSH_KEY` está definido mas `PROD_DOMAIN` está vazio
- **THEN** o job de deploy falha indicando o que falta

## MODIFIED Requirements

### Requirement: Deploy em produção
A produção SHALL rodar na VM OCI `Portfolio` (`sa-saopaulo-1`; shape atual na change `migrate-vm-to-ampere-a1`) em `/portfolio`, com `NGINX_CONF=nginx.prod.conf` e segredos no `.env` da VM, fora do git. O caminho padrão de deploy SHALL ser o job automatizado do CI; `git pull` seguido de `docker compose --profile prod up --build -d <serviço>` feito à mão continua permitido como contingência.

#### Scenario: Deploy de uma correção
- **WHEN** uma correção do gateway é publicada na `main` e o CI passa
- **THEN** o job de deploy reconstrói só o `gateway-api` na VM e o smoke test em `/api/health` responde 200
