## Why

Os dados do Postgres (`nps_db` e `weather_db`) vivem num único volume Docker na VM. O backup semanal do boot volume protege contra perda da VM, mas é incremental, restaura a VM inteira e tem até uma semana de defasagem. Não existe cópia lógica diária, nem retenção definida, nem prova de que um backup restaura. Backup que nunca foi restaurado é uma hipótese.

## What Changes

- Backup lógico diário (`pg_dump -Fc`) de `nps_db` e `weather_db`, executado por um systemd timer no host via `docker compose exec postgres`, sem container novo de longa duração.
- Envio dos dumps para um bucket privado do OCI Object Storage (free tier de 20 GB) declarado em `infra/terraform/`, com lifecycle de retenção (7 diários e 4 semanais) e acesso por instance principal com permissões mínimas, sem credencial em arquivo.
- Runbook `docs/runbooks/restore-postgres.md` e script `scripts/backup/test-restore.sh`, que restaura o dump mais recente num container Postgres temporário e roda consultas de sanidade.
- Alarme por e-mail quando o backup do dia não chegar ao bucket, reaproveitando o tópico `portfolio-alerts` de `infra/terraform/monitoring.tf`.
- O backup semanal do boot volume continua; esta change o complementa.

Fora de escopo: point-in-time recovery (WAL archiving), replicação, criptografia do lado do cliente, backup de `certbot-certs` e do `.env`, backup entre regiões, automação do restore em produção (restaurar em produção é sempre ação humana).

Serviços afetados: postgres (só leitura via `pg_dump`) e infra (Terraform, host). Nenhuma mudança em nginx, frontend, gateway-api, nps-api ou weather-api.

## Capabilities

### New Capabilities

### Modified Capabilities
- `infrastructure`: backup lógico diário do Postgres para o Object Storage, retenção, restauração testada e alerta de falha.

## Impact

- Novos: `scripts/backup/pg-backup.sh`, `scripts/backup/test-restore.sh`, units `scripts/backup/portfolio-pg-backup.service` e `.timer`, `docs/runbooks/restore-postgres.md`, `infra/terraform/object_storage.tf`.
- Alterados: `infra/terraform/monitoring.tf` (alarme), `infra/terraform/variables.tf` (só nomes de variáveis novas), `infra/terraform/README.md`.
- Terraform: bucket, lifecycle policy, dynamic group e policy; somente `plan` revisado, nunca `apply` automático.
- VM: binário `rclone` instalado no host e uma timer; consumo transitório de memória (ver design). Sem container permanente novo.
- Custo: US$ 0 (bem abaixo dos 20 GB do free tier; o budget da tenancy alerta se algo sair do normal).
