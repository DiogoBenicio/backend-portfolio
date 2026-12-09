# infrastructure Specification

## Purpose
Descrever como a plataforma roda: orquestração Docker Compose com healthchecks e limites de memória adequados a uma VM OCI Always Free, banco PostgreSQL compartilhado, seeds idempotentes, e deploy em produção na OCI.

## Requirements

### Requirement: Orquestração por Docker Compose
A stack SHALL ser definida em `docker-compose.yml` com os serviços `nginx`, `gateway-api`, `nps-api`, `weather-api`, `postgres`, `seed` e `seed-nps` na rede bridge `portfolio-network`, e `certbot` apenas no profile `prod`. Cada serviço de longa duração SHALL ter healthcheck e `restart: unless-stopped`, e SHALL iniciar só depois que suas dependências estiverem `healthy` (postgres → APIs → gateway → nginx). Logs SHALL rotacionar (json-file, 10 MB × 3).

#### Scenario: Banco ainda iniciando
- **WHEN** a stack sobe e o postgres ainda não respondeu `pg_isready`
- **THEN** weather-api e nps-api aguardam antes de iniciar

### Requirement: Orçamento de memória
A soma dos limites SHALL caber na VM de 1 GB: postgres 256 MB (`max_connections=30`), weather-api 420 MB (heap máximo 128 MB, SerialGC), nps-api 128 MB, gateway-api 96 MB. Serviço ou dependência nova SHALL justificar seu consumo no design da change.

#### Scenario: Serviço novo proposto
- **WHEN** uma change adiciona um container
- **THEN** o `design.md` mostra o novo total de memória e como ele cabe na VM

### Requirement: Banco compartilhado
Um único PostgreSQL 15 SHALL hospedar os bancos `nps_db` (Prisma, migrations versionadas) e `weather_db` (JPA, `ddl-auto: update`), ambos com o usuário `nps_user`, com dados no volume `postgres-data`. O banco SHALL NÃO ter porta publicada.

#### Scenario: Primeira subida
- **WHEN** o volume está vazio
- **THEN** os scripts de `postgres/init` criam `weather_db` e o seed de NPS é aplicado

### Requirement: Rebuild obrigatório
Qualquer mudança de código ou configuração SHALL ser aplicada com `docker compose up --build -d <serviço>` (o frontend via rebuild do `nginx`); reiniciar sem rebuild SHALL NÃO ser usado para aplicar mudanças.

#### Scenario: Mudança no frontend
- **WHEN** um componente React é alterado
- **THEN** o deploy reconstrói a imagem `nginx`

### Requirement: Deploy em produção
A produção SHALL rodar na VM OCI `Portfolio` (`sa-saopaulo-1`; shape atual na change `migrate-vm-to-ampere-a1`) em `/portfolio`, com `NGINX_CONF=nginx.prod.conf` e segredos no `.env` da VM, fora do git. O caminho padrão de deploy SHALL ser o job automatizado do CI; `git pull` seguido de `docker compose --profile prod up --build -d <serviço>` feito à mão continua permitido como contingência.

#### Scenario: Deploy de uma correção
- **WHEN** uma correção do gateway é publicada na `main` e o CI passa
- **THEN** o job de deploy reconstrói só o `gateway-api` na VM e o smoke test em `/api/health` responde 200

### Requirement: Versionamento sincronizado
Um bump de versão SHALL atualizar o badge e o changelog do `README.md`, a string de versão em `frontend/src/app/page.tsx`, os `package.json` do frontend, do gateway-api e da nps-api e o `<version>` do `weather-api/pom.xml`, seguido da tag `vX.Y.Z`.

#### Scenario: Release 1.2.0
- **WHEN** a versão sobe para 1.2.0
- **THEN** os seis arquivos mostram 1.2.0 e existe a tag `v1.2.0`

### Requirement: Infraestrutura OCI como código
A rede da produção (VCN, internet gateway, route table, security list e subnet `10.0.1.0/24`) e a instância `Portfolio` SHALL estar declaradas em `infra/terraform` e importadas do estado real, sem recriação. Credenciais da OCI, `terraform.tfvars` e o state SHALL NÃO ser versionados.

#### Scenario: Plano após import
- **WHEN** o Terraform é sincronizado com a OCI pela primeira vez
- **THEN** `terraform plan` propõe apenas os imports, sem destruir nem recriar recursos

#### Scenario: Arquivos sensíveis
- **WHEN** o operador roda `git status` depois de `discover.sh` e `terraform plan`
- **THEN** `terraform.tfvars`, `terraform.tfstate` e `tfplan` não aparecem como arquivos a versionar

### Requirement: Superfície de rede mínima
A security list da subnet pública SHALL permitir entrada TCP somente nas portas 22, 80 e 443 (além do ICMP padrão da OCI), com saída liberada. Abrir qualquer outra porta SHALL exigir uma change do OpenSpec com o plano do Terraform anexado.

#### Scenario: Porta de banco
- **WHEN** alguém tenta acessar `163.176.180.186:5432`
- **THEN** a conexão é recusada pela security list

### Requirement: Aplicação revisada e protegida
Todo `terraform apply` SHALL ser precedido de `terraform plan` revisado por um humano. Um plano que destrua ou recrie a instância, a subnet ou a VCN SHALL falhar por proteção (`prevent_destroy`) ou ser interrompido para decisão humana.

#### Scenario: Mudança de shape
- **WHEN** alguém altera `instance_shape` e roda `terraform plan`
- **THEN** o plano é recusado pela proteção contra destruição e a VM não é tocada

### Requirement: Alerta de custo na OCI
A tenancy SHALL ter, em `infra/terraform/`, um budget mensal com alertas por e-mail para gasto real e previsto acima de US$ 1. O e-mail de alerta SHALL vir de `terraform.tfvars` e nunca ser versionado.

#### Scenario: Recurso pago criado por engano
- **WHEN** o gasto previsto do mês passa de US$ 1
- **THEN** o e-mail de alerta recebe a notificação do budget

### Requirement: Backup do disco de boot
O disco de boot da VM SHALL ter uma política de backup semanal que mantenha no máximo 4 cópias, dentro dos 5 backups de volume do free tier.

#### Scenario: Retenção de backup
- **WHEN** a política roda pela quinta semana
- **THEN** o backup mais antigo é removido e restam no máximo 4

### Requirement: Alarmes de disponibilidade da VM
A VM SHALL ter alarmes do Monitoring, notificados por e-mail, para ausência de métricas por 5 minutos e para CPU ou memória acima de 90 % por 15 minutos.

#### Scenario: VM fora do ar
- **WHEN** a VM para de enviar métricas por mais de 5 minutos
- **THEN** o alarme dispara e o e-mail de alerta é notificado

### Requirement: IP público reservado no código
O IP público reservado SHALL estar no state do Terraform com `prevent_destroy`, e a adoção dos guardrails SHALL NOT alterar VM nem rede.

#### Scenario: Plano não toca na VM
- **WHEN** `terraform plan` é gerado para esta change
- **THEN** há só criações de budget, backup, notificações, alarmes e o import do IP; nenhum `destroy`, `replace` ou mudança na VM e na rede

### Requirement: Atualização automática de dependências
O repositório SHALL ter `.github/dependabot.yml` cobrindo `npm` (gateway-api, nps-api, frontend), `maven` (weather-api), `docker` (Dockerfiles e imagens do compose) e `github-actions`, com frequência semanal e atualizações minor e patch agrupadas num PR por ecossistema. Atualizações major SHALL gerar PR separado.

#### Scenario: Semana com várias atualizações
- **WHEN** há cinco atualizações patch de dependências npm do gateway-api numa semana
- **THEN** o Dependabot abre um único PR agrupado para elas

#### Scenario: Atualização major
- **WHEN** sai uma versão major de uma dependência do frontend
- **THEN** o Dependabot abre um PR próprio, fora do grupo minor e patch

### Requirement: Análise estática com CodeQL
O workflow `codeql.yml` SHALL analisar `javascript-typescript` e `java` em todo pull request para a `main` e uma vez por semana, publicando os achados no code scanning do repositório.

#### Scenario: Vulnerabilidade introduzida em PR
- **WHEN** um pull request adiciona código com injeção detectável pelo CodeQL
- **THEN** o alerta aparece no code scanning e no check do PR

### Requirement: Varredura de imagens no CI
O job `docker-build` do `ci.yml` SHALL escanear com Trivy as imagens de `weather-api`, `nps-api`, `gateway-api` e `nginx` e falhar quando houver vulnerabilidade `CRITICAL` ou `HIGH` com correção disponível. O resultado SHALL ser enviado como SARIF ao code scanning.

#### Scenario: Imagem base com CVE corrigível
- **WHEN** a imagem base de uma API tem uma CVE `HIGH` com versão corrigida disponível
- **THEN** o job daquela imagem falha e o achado aparece no code scanning

#### Scenario: CVE sem correção
- **WHEN** uma CVE `CRITICAL` não tem versão corrigida
- **THEN** o job não falha por ela

### Requirement: Exceções de vulnerabilidade justificadas
Toda entrada do `.trivyignore` SHALL ter motivo e data de revisão no comentário anterior, e o CI SHALL falhar se faltar um dos dois ou se a data estiver vencida.

#### Scenario: Entrada sem justificativa
- **WHEN** um commit adiciona um CVE ao `.trivyignore` sem comentário de motivo
- **THEN** o CI falha apontando a linha

#### Scenario: Revisão vencida
- **WHEN** a data de revisão de uma entrada já passou
- **THEN** o CI falha pedindo reavaliação

### Requirement: Actions fixadas por SHA
Toda action usada em `.github/workflows/` SHALL ser referenciada pelo SHA completo do commit, com a tag num comentário na mesma linha, e o Dependabot SHALL manter esses SHAs atualizados.

#### Scenario: Action por tag mutável
- **WHEN** um workflow referencia `actions/checkout@v4`
- **THEN** a revisão do PR rejeita a mudança, pedindo o SHA com a tag em comentário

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

### Requirement: Weather-api sem exceção de vulnerabilidade do Spring
A imagem da `weather-api` SHALL passar na varredura do Trivy (CRITICAL e HIGH com correção) sem entradas do Spring Framework no `.trivyignore`, mantendo o contrato HTTP e o `mem_limit` de 420 MB.

#### Scenario: Varredura da imagem
- **WHEN** o job `docker-build` escaneia a imagem da `weather-api`
- **THEN** o Trivy não acusa CRITICAL nem HIGH com correção e o `.trivyignore` não tem entradas do Spring Framework

#### Scenario: Contrato preservado
- **WHEN** o cliente chama os endpoints públicos da weather-api pelo gateway
- **THEN** as respostas mantêm status e formato anteriores à migração

### Requirement: Backup lógico diário do Postgres
Um systemd timer no host SHALL executar todo dia `pg_dump -Fc` de `nps_db` e `weather_db` por `docker compose exec` no container `postgres` e enviar os dumps ao OCI Object Storage. O backup SHALL NÃO exigir container novo de longa duração e SHALL complementar, sem substituir, o backup semanal do boot volume.

#### Scenario: Execução diária
- **WHEN** o timer dispara às 04:30 UTC
- **THEN** os dumps dos dois bancos aparecem no bucket em `daily/` com a data do dia

#### Scenario: VM desligada na hora do timer
- **WHEN** a VM estava desligada às 04:30 UTC e volta mais tarde
- **THEN** o timer executa o backup perdido na inicialização (`Persistent=true`)

### Requirement: Bucket privado com retenção e acesso mínimo
Os backups SHALL ficar num bucket privado declarado em `infra/terraform/`, sem acesso público e com `prevent_destroy`. Uma lifecycle policy SHALL manter no máximo 8 diários (7 dias) e 5 semanais (28 dias). A VM SHALL acessar o bucket por instance principal com permissão só de criar, ler e listar objetos, sem credencial de longa duração.

#### Scenario: Retenção
- **WHEN** um objeto de `daily/` completa mais de 7 dias
- **THEN** o serviço o apaga pela lifecycle policy

#### Scenario: VM comprometida
- **WHEN** a VM tenta apagar um objeto do bucket
- **THEN** a policy nega a operação

### Requirement: Restauração testada
O repositório SHALL ter o runbook `docs/runbooks/restore-postgres.md` e o script `scripts/backup/test-restore.sh`, que restaura o dump mais recente num container Postgres temporário, roda consultas de sanidade (contagem de linhas e data da última leitura) e remove o container ao final, falhando se qualquer verificação falhar.

#### Scenario: Restauração íntegra
- **WHEN** o operador roda `test-restore.sh` com um dump válido
- **THEN** o script reporta as contagens e a última leitura, sai com código 0 e não deixa container nem arquivo temporário

#### Scenario: Dump corrompido
- **WHEN** o dump mais recente não restaura
- **THEN** o script sai com código diferente de zero indicando o banco e a etapa que falhou

### Requirement: Alerta de backup ausente
Um alarme em `infra/terraform/monitoring.tf` SHALL notificar o tópico `portfolio-alerts` por e-mail quando um backup diário não chegar ao bucket, isto é, quando o bucket ficar mais de 24 horas sem objeto novo (o limite de espera aceito pelo OCI Monitoring é 24 h).

#### Scenario: Timer parado
- **WHEN** nenhum objeto novo chega ao bucket por mais de 24 horas
- **THEN** o e-mail de alerta recebe a notificação do alarme
