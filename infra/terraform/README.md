# infra/terraform — OCI

Infraestrutura da produção (VCN, subnet, internet gateway, route table, security list e a VM `Portfolio`) declarada em Terraform e importada do que já existe no console.

## Primeira sincronização

```bash
# 1. Credenciais (uma vez): gere a API key e o ~/.oci/config
oci setup config            # tenancy OCID, user OCID, região sa-saopaulo-1
# Envie a chave pública (~/.oci/oci_api_key_public.pem) em: Console → Perfil → API keys

# 2. Descobrir OCIDs reais e gerar terraform.tfvars
./discover.sh

# 3. Import seguro
terraform init
terraform fmt -recursive && terraform validate
terraform plan -out tfplan   # esperado: "6 to import, 0 to add, 0 to destroy"
```

Ajuste `network.tf`/`compute.tf` até o plano mostrar só os imports (sem `destroy`, sem `must be replaced`). Diferenças em regras da security list = o estado real diverge do declarado: decida qual vale antes de aplicar.

```bash
terraform apply tfplan       # só registra os imports no state
```

## Guardrails do free tier

Recursos adicionais (change `oci-free-tier-guardrails`) para manter o custo em US$ 0 e avisar quando algo sair do normal.

| Arquivo | Recursos | O que faz | Por que é free tier |
|---|---|---|---|
| `budget.tf` | budget `portfolio-free-tier` + 2 alert rules | Budget de US$ 1/mês na tenancy; e-mail quando o gasto real ou a previsão chegar a 100% | Budgets e alertas não têm custo; o valor de US$ 1 só serve de gatilho |
| `backup.tf` | política `portfolio-boot-weekly` + assignment no boot volume | Backup incremental semanal (domingo 03:00 UTC), retenção de 27 dias | Máximo de 4 cópias; o free tier inclui 5 backups de volume. As políticas padrão (Bronze/Silver) retêm mais e cobrariam |
| `monitoring.tf` | tópico `portfolio-alerts`, assinatura de e-mail e 3 alarmes | Alarmes de CPU > 90% e memória > 90% por 15 min, e VM sem métricas por 5 min | Monitoring e Notifications (e-mail) têm cota gratuita bem acima deste uso |
| `public_ip.tf` | IP público reservado (import) | Declara o IP da VM como `RESERVED`, que sobrevive à troca/recriação da VM; tem `prevent_destroy` | IP reservado em uso por uma instância é gratuito |
| `object_storage.tf` | bucket `portfolio-pg-backups` (privado, `prevent_destroy`), lifecycle (`daily/` 7 dias, `weekly/` 28 dias), dynamic group `portfolio-vm`, policy da VM e policy de serviço do lifecycle | Backup lógico diário do Postgres (change `add-postgres-backup-restore`; runbook em `docs/runbooks/restore-postgres.md`) | Dumps pequenos, bem abaixo dos 20 GB do free tier. A VM acessa por instance principal com permissão de criar/ler/listar, sem delete: **nenhum segredo** (sem chave S3, sem chave de API) |
| `monitoring.tf` (alarme extra) | `portfolio-backup-postgres-ausente` | E-mail quando um backup diário falta (bucket >24 h sem PutObject; `pending_duration` máximo da OCI) | Mesma cota gratuita de Monitoring |

Dynamic group e policies são recursos da tenancy: revise o `plan` (esperado: só adições) e aplique só com decisão do dono. Variáveis opcionais com default: `backup_bucket_name`, `backup_daily_retention_days`, `backup_weekly_retention_days`.

### Variáveis novas

- `alert_email` (obrigatória, `sensitive`): destino dos alertas de budget e de monitoramento. Defina em `terraform.tfvars` (não versionado); o `discover.sh` não a gera, mas preserva `alert_email` e `ssh_allowed_cidr` ao regenerar o arquivo (cópia em `terraform.tfvars.bak`).
- `public_ip_id` e `public_ip_display_name`: geradas pelo `discover.sh` a partir do IP público da VNIC da VM e usadas no import do IP reservado.

### Pendências manuais

- **Confirmação do e-mail:** a assinatura nasce `PENDING`. Clique no link de confirmação enviado pela OCI e verifique:
  ```bash
  oci ons subscription list --compartment-id <tenancy_ocid> --query 'data[].{endpoint:endpoint,state:"lifecycle-state"}'   # esperado: ACTIVE
  ```
  Sem isso nenhum alerta chega, nem o do budget.
- **Alarme de memória:** depende do plugin "Compute Instance Monitoring" do Oracle Cloud Agent estar habilitado na VM. Sem ele a métrica `MemoryUtilization` não existe e o alarme nunca dispara.

### Plano esperado

```bash
terraform plan -out tfplan   # esperado: "1 to import, 10 to add, 0 to change, 0 to destroy"
```

O import é o IP reservado; os 10 adds são budget (1) + alert rules (2) + política e assignment de backup (2) + tópico e assinatura (2) + alarmes (3). Qualquer `change` ou `destroy` na VM, boot volume ou subnet = pare e investigue.

## Regras

- `terraform.tfvars`, `*.tfstate` e `~/.oci` nunca vão para o git.
- Instância, VCN e subnet têm `prevent_destroy`. Plano que recria a VM = pare (troca o IP público e derruba o site).
- Mudanças de rede/VM passam por change do OpenSpec (capability `infrastructure`).
