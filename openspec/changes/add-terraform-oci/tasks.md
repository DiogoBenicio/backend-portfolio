# Tasks

## 1. Ferramentas (agente: deploy)

- [x] 1.1 Atualizar o OpenSpec CLI para 2.3.0 e verificar com `openspec --version`
- [x] 1.2 Confirmar Terraform ≥ 1.6 instalado com `terraform -version` (1.17.2)
- [x] 1.3 Instalar o OCI CLI em venv isolado com link em `~/.local/bin/oci` e verificar com `oci --version` (3.97.1)

## 2. Código Terraform (agente: deploy)

- [x] 2.1 Criar `infra/terraform/` (versions, variables, network, compute, imports, outputs) e verificar com `terraform fmt -recursive && terraform validate`
- [x] 2.2 Adicionar `prevent_destroy` e `ignore_changes` em VCN, subnet e instância e verificar no código que nenhum atributo de criação da VM fica gerenciado
- [x] 2.3 Criar `discover.sh` somente leitura que gera `terraform.tfvars` e verificar com `bash -n discover.sh`
- [x] 2.4 Criar `.gitignore` (tfvars, tfstate, .terraform, tfplan) e `terraform.tfvars.example` e verificar com `git check-ignore infra/terraform/terraform.tfvars`
- [x] 2.5 Documentar o fluxo em `infra/terraform/README.md` e na skill `terraform-oci`, e verificar que os comandos documentados existem no código

## 3. Sincronização com a OCI (operador + agente deploy)

- [ ] 3.1 Rodar `oci setup config`, enviar a chave pública no console e verificar com `oci iam region list` sem erro de autenticação
- [ ] 3.2 Rodar `./discover.sh` e verificar que `terraform.tfvars` foi gerado com os seis OCIDs
- [ ] 3.3 Rodar `terraform init && terraform plan -out tfplan` e verificar "6 to import, 0 to add, 0 to destroy" (ajustar código se houver diff)
- [ ] 3.4 Com aprovação do usuário, rodar `terraform apply tfplan` e verificar com `terraform state list` os seis recursos
- [ ] 3.5 Rodar `terraform plan` de novo e verificar "No changes"

## Workflow follow-up

- Revisar a change com o agente `reviewer` (skill `terraform-oci` + `security-checklist`).
- Arquivar com `openspec archive add-terraform-oci` depois do grupo 3, para mover o requisito para `openspec/specs/infrastructure`.
