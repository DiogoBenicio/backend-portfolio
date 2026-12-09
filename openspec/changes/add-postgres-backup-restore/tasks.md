## 1. Scripts de backup (agente: deploy)

- [x] 1.1 Escrever `scripts/backup/pg-backup.sh` (`set -euo pipefail`, `pg_dump -Fc` dos dois bancos via `docker compose exec -T`, arquivo temporário em `/var/backups/portfolio`, upload por rclone para `daily/AAAA-MM-DD/` e também `weekly/AAAA-Wss/` aos domingos, limpeza local, código de saída diferente de zero em qualquer falha); verificar com `shellcheck` e execução local contra a stack de dev com um remoto rclone de teste (`local:` em diretório temporário)
- [x] 1.2 Escrever `portfolio-pg-backup.service` (`Type=oneshot`, `EnvironmentFile=/etc/portfolio-backup.env`, `Nice`/`IOSchedulingClass=idle`, `OnFailure=` para unit de aviso no journal) e `portfolio-pg-backup.timer` (04:30 UTC, `Persistent=true`); verificar com `systemd-analyze verify`

## 2. Teste de restauração e runbook (agente: deploy)

- [x] 2.1 Escrever `scripts/backup/test-restore.sh` (baixa o dump mais recente de `daily/`, `postgres:15-alpine` temporário com `--memory 96m`, `pg_restore`, consultas de sanidade, limpeza garantida por `trap`); verificar com `shellcheck` e execução local com um dump gerado da stack de dev, incluindo um dump truncado que deve falhar
- [x] 2.2 Escrever `docs/runbooks/restore-postgres.md` (restaurar um banco ou os dois em produção, parada dos serviços dependentes, verificação pós-restore, reversão, onde estão os dumps e a política de retenção); verificar relendo o passo a passo contra a stack de dev sem comandos faltando

## 3. Terraform (agente: deploy)

- [x] 3.1 Spike: validar em conta real que rclone com `instance_principal_auth` lista, envia e lê objetos no bucket com a policy mínima (sem delete), e que a MQL do alarme de ausência com janela de 24 h (26 h rejeitado pela OCI) é aceita; registrar o resultado no `design.md` (resolve as questões em aberto) (spike em 2026-12-08: list/put/get ok, delete negado; PT26H rejeitado, alarme com PT24H; registrado no design.md)
- [x] 3.2 Criar `infra/terraform/object_storage.tf` (data source do namespace, bucket privado com `prevent_destroy`, lifecycle policy `daily/` 7 dias e `weekly/` 28 dias, dynamic group, policy mínima da VM e policy de serviço do lifecycle) e variáveis só com nomes em `variables.tf`; verificar com `terraform validate` e `terraform plan` sem destruir nem recriar recursos existentes
- [x] 3.3 Adicionar o alarme de ausência de backup em `monitoring.tf` reutilizando `oci_ons_notification_topic.alerts`; verificar com `terraform plan` mostrando só adições
- [x] 3.4 Atualizar `infra/terraform/README.md` com o novo conjunto de recursos e a confirmação de que nenhum segredo é necessário; verificar com `git status` sem `terraform.tfvars`, `*.tfstate` ou `tfplan` rastreados

## 4. Testes automatizados (agente: test-engineer)

- [x] 4.1 Escrever testes em shell (bats ou equivalente) para `pg-backup.sh` e `test-restore.sh` com remoto rclone local e Postgres descartável: caminho feliz, falha de `pg_dump`, falha de upload, dump corrompido, limpeza de temporários; verificar com a suíte passando e cobrindo os quatro cenários da spec
- [ ] 4.2 Rodar a suíte no job do CI se `add-ci-cd-pipeline` já estiver mesclada; verificar com o job verde (senão, deixar como follow-up registrado) — **job `backup-scripts` criado; aguarda o primeiro run verde no GitHub Actions**

## 5. Ativação (operador)

- [x] 5.1 Revisar o `terraform plan` e, com decisão explícita do dono, executar o `apply`; verificar com bucket e policies visíveis no console e o plan seguinte sem diferenças (plan 6 to add revisado e aprovado pelo dono; apply em 2026-12-08 (alarme reaplicado com PT24H); plan seguinte sem diferenças)
- [x] 5.2 Na VM: instalar o rclone (binário oficial, versão fixada, checksum conferido), criar `/etc/portfolio-backup.env` com `BACKUP_BUCKET`, `BACKUP_NAMESPACE`, `BACKUP_REGION` e `BACKUP_COMPARTMENT_OCID` (permissão 0600, fora do git), copiar as units e habilitar com `systemctl enable --now portfolio-pg-backup.timer`; verificar com `systemctl list-timers` e `free -m` antes e durante uma execução manual (rclone v1.76.0 com SHA256 conferido, /etc/portfolio-backup.env 0600 root, units instaladas, timer ativo (próximo 04:30 UTC); memória livre 448 → 433 MB durante a execução)
- [x] 5.3 Executar `systemctl start portfolio-pg-backup.service` uma vez; verificar os dois dumps em `daily/` no console do OCI (backup manual ok: daily/2026-12-09 com nps_db.dump, weather_db.dump e manifest.txt no bucket)
- [x] 5.4 Executar `scripts/backup/test-restore.sh` uma vez com o dump real e registrar data, contagens e resultado no runbook; verificar com saída de sucesso e sem container residual (`docker ps -a`) (restauração do dump baixado do bucket: 21/21 e 1835/1835, sem container residual; registrado no runbook)
- [ ] 5.5 Provocar o alarme (parar a timer por mais de 24 h ou usar a janela de teste do spike) e confirmar o e-mail; verificar com o e-mail recebido e a timer reativada

## Pendências no arquivamento (2026-12-08)

A 5.5 (provocar o alarme e confirmar o e-mail) exige mais de 24 h sem backup; foi consolidada em [`docs/runbooks/pendencias-operador.md`](../../../../docs/runbooks/pendencias-operador.md). A 4.2 (job `backup-scripts` verde) também foi para lá, até o primeiro run no GitHub.
