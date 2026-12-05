---
name: terraform-oci
description: Terraform da OCI (VCN, subnet, security list, VM) — import, state local, fluxo plan/apply seguro. Use em `infra/terraform/`.
---

# Terraform + OCI

## Layout (`infra/terraform/`)

`versions.tf` (provider `oracle/oci`) · `variables.tf` · `terraform.tfvars` (**não versionado**; exemplo em `terraform.tfvars.example`) · `network.tf` (VCN, IGW, route table, security list, subnet) · `compute.tf` (instância) · `imports.tf` (blocos `import {}` dos recursos já existentes) · `outputs.tf`.

## Fatos da produção

Região `sa-saopaulo-1`, AD `rmeJ:SA-SAOPAULO-1-AD-1`, compartment = tenancy raiz. Instância `Portfolio`, shape `VM.Standard.E2.1.Micro` (Always Free, 1 OCPU/1 GB), boot volume 100 GB, subnet `10.0.1.0/24`. IP público: `terraform output` (não fixe em arquivo versionado). Ingress esperado: 22, 80, 443.

## Autenticação

Provider usa `~/.oci/config` (perfil `DEFAULT`), criado por `oci setup config` com a API key enviada ao usuário no console. Nunca coloque OCID de usuário, fingerprint ou chave privada em arquivo versionado.

## Fluxo seguro

1. `terraform init` → `terraform fmt -recursive` → `terraform validate`.
2. `terraform plan -out tfplan` e **leia o plano**. Qualquer `destroy` ou `must be replaced` na instância, boot volume ou subnet = pare e pergunte ao usuário. Recriar a VM troca o IP público e derruba o site e o DNS.
3. Import: a instância e a rede já existem; use os blocos `import {}` e ajuste os atributos até o plano mostrar **"No changes"** (ou só mudanças inofensivas) antes de qualquer `apply`.
4. `terraform apply tfplan` só com pedido explícito. Atributos que a OCI preenche sozinha e geram diff eterno (ex.: `metadata.user_data`, `source_details`) vão em `lifecycle { ignore_changes = [...] }` com comentário.
5. State: local (`terraform.tfstate`, não versionado, contém dados sensíveis). Migrar para backend remoto (Object Storage S3-compat) é decisão do usuário.

## Mudanças

Rede/porta nova, troca de shape ou de imagem = change do OpenSpec (capability `infrastructure`), com o plano do Terraform anexado ao `design.md`.
