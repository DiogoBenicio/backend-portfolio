## ADDED Requirements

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
