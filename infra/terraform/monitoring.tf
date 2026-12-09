# Alertas da VM: tópico de notificação (e-mail) e alarmes de CPU, memória e queda.

resource "oci_ons_notification_topic" "alerts" {
  compartment_id = var.compartment_id
  name           = "portfolio-alerts"
  description    = "Alertas de monitoramento da VM do portfólio."
}

# A assinatura fica pendente até o usuário confirmar o link recebido por e-mail.
resource "oci_ons_subscription" "alerts_email" {
  compartment_id = var.compartment_id
  topic_id       = oci_ons_notification_topic.alerts.id
  protocol       = "EMAIL"
  endpoint       = var.alert_email
}

# CPU alta por 15 min.
resource "oci_monitoring_alarm" "cpu_high" {
  compartment_id        = var.compartment_id
  metric_compartment_id = oci_core_instance.portfolio.compartment_id
  display_name          = "portfolio-cpu-alta"
  namespace             = "oci_computeagent"
  query                 = "CpuUtilization[5m]{resourceId = \"${oci_core_instance.portfolio.id}\"}.mean() > 90"
  severity              = "WARNING"
  pending_duration      = "PT15M"
  destinations          = [oci_ons_notification_topic.alerts.id]
  is_enabled            = true
  body                  = "CPU da VM do portfólio acima de 90% por mais de 15 minutos."
}

# Memória alta por 15 min (exige Oracle Cloud Agent com monitoramento ativo).
resource "oci_monitoring_alarm" "memory_high" {
  compartment_id        = var.compartment_id
  metric_compartment_id = oci_core_instance.portfolio.compartment_id
  display_name          = "portfolio-memoria-alta"
  namespace             = "oci_computeagent"
  query                 = "MemoryUtilization[5m]{resourceId = \"${oci_core_instance.portfolio.id}\"}.mean() > 90"
  severity              = "WARNING"
  pending_duration      = "PT15M"
  destinations          = [oci_ons_notification_topic.alerts.id]
  is_enabled            = true
  body                  = "Memória da VM do portfólio acima de 90% por mais de 15 minutos."
}

# Sem métricas por 5 min: VM provavelmente parada ou fora do ar.
resource "oci_monitoring_alarm" "vm_absent" {
  compartment_id        = var.compartment_id
  metric_compartment_id = oci_core_instance.portfolio.compartment_id
  display_name          = "portfolio-vm-sem-metricas"
  namespace             = "oci_computeagent"
  query                 = "CpuUtilization[1m]{resourceId = \"${oci_core_instance.portfolio.id}\"}.absent()"
  severity              = "CRITICAL"
  pending_duration      = "PT5M"
  destinations          = [oci_ons_notification_topic.alerts.id]
  is_enabled            = true
  body                  = "A VM do portfólio parou de enviar métricas por mais de 5 minutos. Verifique se está no ar."
}

# Backup do Postgres ausente: nenhum PutObject no bucket de backups (backup diário às 04:30 UTC).
# Cobre VM fora do ar, timer parado e rclone quebrado sem nenhuma ferramenta na VM.
# A OCI limita pending_duration a PT24H (spike 3.1, 2026-12-08: PT26H rejeitado com 400). Com o timer sem
# atraso aleatório, os PUTs caem sempre no balde de 1 h das 04:00; entre dois backups a ausência dura ~23 h,
# então o alarme só dispara quando um backup diário falta (~25 h depois do último; backup atrasado após a VM ficar fora pode gerar falso positivo).
resource "oci_monitoring_alarm" "pg_backup_absent" {
  compartment_id        = var.compartment_id
  metric_compartment_id = var.compartment_id
  display_name          = "portfolio-backup-postgres-ausente"
  namespace             = "oci_objectstorage"
  query                 = "PutRequests[1h]{resourceDisplayName = \"${var.backup_bucket_name}\"}.absent()"
  severity              = "CRITICAL"
  pending_duration      = "PT24H"
  destinations          = [oci_ons_notification_topic.alerts.id]
  is_enabled            = true
  body                  = "Nenhum backup do Postgres chegou ao bucket ${var.backup_bucket_name} em mais de 24 horas (um backup diário faltou). Veja: systemctl status portfolio-pg-backup.timer na VM."
}
