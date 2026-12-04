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

## Regras

- `terraform.tfvars`, `*.tfstate` e `~/.oci` nunca vão para o git.
- Instância, VCN e subnet têm `prevent_destroy`. Plano que recria a VM = pare (troca o IP público e derruba o site).
- Mudanças de rede/VM passam por change do OpenSpec (capability `infrastructure`).
