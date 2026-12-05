## 1. Preparação (agente: deploy)

- [x] 1.1 Confirmar que `oci-free-tier-guardrails` está aplicada (IP reservado no state, backup do boot existente)
- [x] 1.2 Verificar arm64 nas imagens base de todos os Dockerfiles e do compose; registrar no design qualquer troca
- [ ] 1.3 Revisar limites de memória no `docker-compose.yml` conforme o requisito; verificar com `docker compose config`

## 2. Nova VM (agente: deploy, apply com aprovação)

- [x] 2.1 Declarar `oci_core_instance.portfolio_a1` (A1.Flex 2/12, Ubuntu 22.04 aarch64, boot 50 GB, cloud-init com Docker e chave SSH) e verificar `terraform plan` → só "1 to add"
- [ ] 2.2 Com aprovação, `terraform apply tfplan`; verificar VM RUNNING e SSH pelo IP privado/efêmero temporário ou bastion
- [ ] 2.3 Clonar o repo em `/portfolio`, copiar `.env` e certificados, subir a stack e verificar healthchecks

## 3. Corte (operador + agente deploy)

- [ ] 3.1 Modo manutenção na VM antiga, `pg_dump -Fc`, copiar e `pg_restore` na nova; verificar contagem de linhas das tabelas principais
- [ ] 3.2 Reatribuir o IP reservado para a VM A1; verificar `https://` (certificado, painel, NPS)
- [ ] 3.3 Parar a VM E2; atualizar `deploy_oci_workflow` e o alias `portfolio-oci` se o usuário SSH mudar

## 4. Encerramento (após 7 dias, com aprovação)

- [ ] 4.1 Remover `oci_core_instance.portfolio` do Terraform (tirar `prevent_destroy`), `terraform plan` → só o destroy da E2; aplicar com aprovação
- [ ] 4.2 Atualizar CLAUDE.md, README e specs (VM A1) e verificar `openspec validate --all --strict`
