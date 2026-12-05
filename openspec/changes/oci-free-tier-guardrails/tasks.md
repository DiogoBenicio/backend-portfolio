## 1. Terraform (agente: deploy)

- [x] 1.1 Adicionar variável `alert_email` (sensitive) em `variables.tf` e placeholder em `terraform.tfvars.example`; verificar com `terraform validate`
- [x] 1.2 Criar `budget.tf` (budget US$ 1 na tenancy + regras ACTUAL e FORECAST); verificar com `terraform validate`
- [x] 1.3 Criar `backup.tf` (política semanal, retenção 4 semanas, atribuída ao boot volume da VM via data source); verificar com `terraform validate`
- [x] 1.4 Criar `monitoring.tf` (tópico ONS, assinatura EMAIL, alarmes de CPU, memória e ausência); verificar com `terraform validate`
- [x] 1.5 Importar o IP reservado (`oci_core_public_ip`, `prevent_destroy`, `ignore_changes = [private_ip_id]`); verificar com `terraform validate`
- [x] 1.6 Atualizar `infra/terraform/README.md` com os recursos novos e a confirmação do e-mail

## 2. Aplicação (operador + agente deploy)

- [x] 2.1 Preencher `alert_email` em `terraform.tfvars`; rodar `terraform plan -out tfplan` e verificar "1 to import, N to add, 0 to change, 0 to destroy" sem tocar em VM/rede
- [x] 2.2 Com aprovação do usuário, `terraform apply tfplan`; verificar com `terraform plan` → "No changes"
- [x] 2.3 Usuário confirma a assinatura pelo link do e-mail; verificar com `oci ons subscription list` estado ACTIVE
- [x] 2.4 Verificar no console que o plugin de monitoramento do Cloud Agent está ativo e que o alarme de memória recebe dados
