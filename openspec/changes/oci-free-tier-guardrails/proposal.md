## Why

A conta da OCI não tem budget, alarme nem backup. Um recurso pago criado por engano passa despercebido, a VM pode cair sem aviso e o disco de boot (que guarda o banco) não tem cópia. O IP público reservado também está fora do Terraform. Tudo isso cabe no free tier.

## What Changes

- Budget mensal na tenancy com alerta por e-mail a partir de gasto real > US$ 1 e previsto > US$ 1.
- Política de backup própria para o disco de boot: semanal, guardando 4 cópias (free tier permite 5 backups de volume).
- Tópico de Notifications com assinatura por e-mail e alarmes do Monitoring: VM sem métricas (fora do ar), CPU > 90 % por 15 min, memória > 90 % por 15 min.
- IP público reservado importado no Terraform com `prevent_destroy`.
- E-mail de alerta vem de variável (`alert_email`) em `terraform.tfvars`, nunca no código versionado.

## Capabilities

### New Capabilities

### Modified Capabilities
- `infrastructure`: guardrails de custo, backup e monitoramento da conta OCI declarados em Terraform.

## Impact

- `infra/terraform/`: novos arquivos `budget.tf`, `backup.tf`, `monitoring.tf`, import do IP reservado, variável `alert_email`.
- Nenhuma mudança na VM, rede ou containers; deploy da aplicação não é afetado.
- Custo: US$ 0 (budget, Monitoring, Notifications por e-mail até 1000/mês e 5 backups de volume são Always Free).
