## Why

A VM, a VCN, a subnet e a security list da produção foram criadas à mão no console da OCI. Não há registro versionado de quais portas estão abertas nem como recriar o ambiente; uma mudança acidental no console passa despercebida e uma perda da VM exigiria reconstruir tudo de memória.

## What Changes

- Novo diretório `infra/terraform/` com provider `oracle/oci`, declarando VCN, internet gateway, route table, security list (ingress só em 22, 80 e 443), subnet `10.0.1.0/24` e a instância `Portfolio` (`VM.Standard.E2.1.Micro`).
- Blocos `import {}` para trazer os recursos existentes ao state sem recriá-los; `prevent_destroy` em VCN, subnet e instância; `ignore_changes` nos atributos que só existem na criação da VM.
- `discover.sh` (somente leitura) que descobre os OCIDs reais a partir da instância e gera `terraform.tfvars`.
- OCI CLI instalado na máquina do operador para autenticação (`oci setup config`).
- `.gitignore` próprio: `*.tfvars`, `*.tfstate`, `.terraform/` e `tfplan` nunca versionados.

### Fora de escopo

- Backend remoto de state (Object Storage) — fica local por enquanto.
- DNS do domínio (gerenciado fora da OCI).
- Provisionamento do software da VM (Docker, swap, fail2ban) e pipeline de deploy.
- Restringir a origem da porta 22 (variável `ssh_allowed_cidr` existe, default aberto até decisão do usuário).

## Capabilities

### New Capabilities

_Nenhuma._

### Modified Capabilities

- `infrastructure`: passa a exigir que a rede e a VM da OCI estejam declaradas em Terraform, com plano revisado antes de qualquer aplicação.

## Impact

- **Serviços afetados:** infra (OCI). Nenhum container, rota ou código de aplicação muda.
- **Novos arquivos:** `infra/terraform/*`.
- **Dependências do operador:** Terraform ≥ 1.6, OCI CLI, `jq`, API key da OCI.
- **Risco:** um `apply` mal revisado poderia recriar a VM (troca de IP público e site fora do ar) — mitigado por `prevent_destroy`, `ignore_changes` e deny de `terraform apply/destroy` para agentes.
