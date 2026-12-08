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

# Backup do Postgres ausente: nenhum PutObject no bucket de backups por 26 h (backup diário às 04:30 UTC).
# Cobre VM fora do ar, timer parado e rclone quebrado sem nenhuma ferramenta na VM.
# ATENÇÃO: PT26H e a MQL ainda não foram validadas na API (spike 3.1 da change add-postgres-backup-restore).
resource "oci_monitoring_alarm" "pg_backup_absent" {
  compartment_id        = var.compartment_id
  metric_compartment_id = var.compartment_id
  display_name          = "portfolio-backup-postgres-ausente"
  namespace             = "oci_objectstorage"
  query                 = "PutRequests[1h]{resourceDisplayName = \"${var.backup_bucket_name}\"}.absent()"
  severity              = "CRITICAL"
  pending_duration      = "PT26H"
  destinations          = [oci_ons_notification_topic.alerts.id]
  is_enabled            = true
  body                  = "Nenhum backup do Postgres chegou ao bucket ${var.backup_bucket_name} nas últimas 26 horas. Veja: systemctl status portfolio-pg-backup.timer na VM."
}
