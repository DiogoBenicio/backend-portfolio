## Context

A produção é uma única VM Always Free em `sa-saopaulo-1` (AD `rmeJ:SA-SAOPAULO-1-AD-1`, compartment = tenancy raiz), IP público `163.176.180.186`, subnet `10.0.1.0/24`, boot volume de 100 GB. Tudo foi criado pelo console. Os OCIDs de instância e tenancy foram lidos do metadata service da VM; os da rede só podem ser obtidos pela API com credenciais.

## Goals / Non-Goals

**Goals:** declarar o estado atual sem alterá-lo; tornar visível e revisável qualquer mudança de rede/VM; impedir recriação acidental da VM.

**Non-Goals:** reprovisionar a VM, gerenciar DNS, configurar o sistema operacional, state remoto.

## Decisions

**D1 — Import declarativo (`import {}`) em vez de `terraform import` manual.**
Contexto: seis recursos existentes. Alternativas: comandos `terraform import` um a um; `-generate-config-out` puro. Escolha: blocos `import` com ids vindos de variáveis e recursos escritos à mão. Consequências: o import aparece no `plan` e é revisável antes de gravar o state; o código fica legível (não gerado). `-generate-config-out` continua útil para comparar atributos se o plano divergir.

**D2 — Descoberta dos OCIDs por script somente leitura.**
Contexto: ids da rede não estão no metadata da VM. Alternativas: copiar do console à mão; data sources no próprio Terraform. Escolha: `discover.sh` com OCI CLI, partindo do OCID da instância (vnic → subnet → vcn/route table/security list/IGW). Consequências: zero digitação de OCIDs; ids de import ficam conhecidos no plan (data sources não servem como id de import).

**D3 — Proteções contra recriação.**
Contexto: recriar a VM troca o IP e derruba o site. Escolha: `prevent_destroy` em VCN, subnet e instância; `ignore_changes` em `source_details`, `create_vnic_details`, `metadata` e demais atributos de criação; deny de `terraform apply`/`destroy` no `.claude/settings.json`. Consequências: mudanças de imagem/shape exigem remover a proteção conscientemente, via change.

**D4 — State local, fora do git.**
Alternativas: Object Storage S3-compatível; Terraform Cloud. Escolha: local por ora (um operador, uma VM). Consequências: o state contém dados sensíveis e fica só na máquina do operador; migração para backend remoto é decisão futura.

**D5 — Security list declarada com as regras esperadas (22/80/443 + ICMP padrão).**
Consequências: se o estado real tiver portas extras, o `plan` mostrará a remoção — o operador decide qual lado vale antes do `apply`.

Memória/operação na VM: nenhum impacto — nada roda na VM.

## Risks / Trade-offs

- [Plano diverge do real e alguém aplica sem ler] → deny para agentes, `prevent_destroy`, README com o critério "só imports, nenhum destroy".
- [Route table/security list são os defaults da VCN] → importados como recursos comuns; apagar a VCN continua bloqueado por `prevent_destroy`.
- [Porta 22 aberta para o mundo] → variável `ssh_allowed_cidr` pronta; restrição fica para decisão do usuário.

## Migration Plan

1. `oci setup config` + upload da chave pública no console.
2. `./discover.sh` → `terraform.tfvars`.
3. `terraform init && terraform validate && terraform plan -out tfplan` → esperado: 6 imports, 0 add, 0 destroy.
4. Ajustar código até o plano ficar limpo; `terraform apply tfplan` só para registrar os imports.
Rollback: apagar o state local; nenhum recurso da OCI é alterado pelo import.

## Open Questions

- Restringir SSH a um IP fixo?
- Migrar o state para Object Storage?
