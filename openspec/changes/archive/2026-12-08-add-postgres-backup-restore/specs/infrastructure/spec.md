## ADDED Requirements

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
