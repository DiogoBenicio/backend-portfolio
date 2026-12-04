## ADDED Requirements

### Requirement: Infraestrutura OCI como código
A rede da produção (VCN, internet gateway, route table, security list e subnet `10.0.1.0/24`) e a instância `Portfolio` SHALL estar declaradas em `infra/terraform` e importadas do estado real, sem recriação. Credenciais da OCI, `terraform.tfvars` e o state SHALL NÃO ser versionados.

#### Scenario: Plano após import
- **WHEN** o Terraform é sincronizado com a OCI pela primeira vez
- **THEN** `terraform plan` propõe apenas os imports, sem destruir nem recriar recursos

#### Scenario: Arquivos sensíveis
- **WHEN** o operador roda `git status` depois de `discover.sh` e `terraform plan`
- **THEN** `terraform.tfvars`, `terraform.tfstate` e `tfplan` não aparecem como arquivos a versionar

### Requirement: Superfície de rede mínima
A security list da subnet pública SHALL permitir entrada TCP somente nas portas 22, 80 e 443 (além do ICMP padrão da OCI), com saída liberada. Abrir qualquer outra porta SHALL exigir uma change do OpenSpec com o plano do Terraform anexado.

#### Scenario: Porta de banco
- **WHEN** alguém tenta acessar `163.176.180.186:5432`
- **THEN** a conexão é recusada pela security list

### Requirement: Aplicação revisada e protegida
Todo `terraform apply` SHALL ser precedido de `terraform plan` revisado por um humano. Um plano que destrua ou recrie a instância, a subnet ou a VCN SHALL falhar por proteção (`prevent_destroy`) ou ser interrompido para decisão humana.

#### Scenario: Mudança de shape
- **WHEN** alguém altera `instance_shape` e roda `terraform plan`
- **THEN** o plano é recusado pela proteção contra destruição e a VM não é tocada
