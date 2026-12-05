## Context

Terraform sincronizado em 2026-12-04 (6 recursos, state local). A VM é `VM.Standard.E2.1.Micro` com 1 GB; o disco de boot de 100 GB guarda o volume do Postgres. IP 163.176.180.186 é reservado (`lifetime = RESERVED`), atribuído ao IP privado da VNIC.

## Goals / Non-Goals

**Goals:** avisar sobre custo e queda; ter cópia do disco; trazer o IP reservado para o código.
**Non-Goals:** migrar a VM (change `migrate-vm-to-ampere-a1`); fechar SSH; backup lógico do Postgres (pg_dump) para Object Storage.

## Decisions

- **Budget alvo na tenancy** (`target_type = COMPARTMENT`, tenancy OCID), valor US$ 1, duas regras (ACTUAL e FORECAST, 100 %). Alternativa: só ACTUAL — descartada, o forecast avisa antes de cobrar.
- **Política de backup própria** (`oci_core_volume_backup_policy`) com schedule semanal `INCREMENTAL`, `retention_seconds` = 27 dias (2332800; com 4 semanas exatas o 5º backup nasceria antes do mais antigo expirar), atribuída ao boot volume (`oci_core_volume_backup_policy_assignment`). Alternativa: Bronze/Silver — descartadas, retêm mais de 5 cópias e passam a cobrar.
- **Alarmes** em `oci_monitoring_alarm` com namespace `oci_computeagent`: `CpuUtilization[5m].mean() > 90`, `MemoryUtilization[5m].mean() > 90` com `pending_duration = PT15M`, e `CpuUtilization[1m].absent()` para queda (PT5M). Destino: `oci_ons_notification_topic` + `oci_ons_subscription` (EMAIL). A assinatura exige confirmação manual pelo link do e-mail.
- **IP reservado** via bloco `import` em `oci_core_public_ip` com `lifetime = "RESERVED"`, `private_ip_id` em `ignore_changes` (a migração para A1 vai reatribuí-lo), `prevent_destroy = true`.
- **`alert_email`** como variável `sensitive`, preenchida em `terraform.tfvars` (gitignored) e no `.example` como placeholder.

## Risks / Trade-offs

- [Métricas de memória dependem do Oracle Cloud Agent ativo na VM] → verificar no console se o plugin "Compute Instance Monitoring" está habilitado; se não, alarme de memória fica sem dados (o de ausência usa CPU).
- [Backup do boot volume é crash-consistent, não consistente do Postgres] → aceitável para recuperação de desastre; pg_dump fica como melhoria futura.
- [Assinatura de e-mail pendente] → alarmes não notificam até o usuário confirmar o link.
