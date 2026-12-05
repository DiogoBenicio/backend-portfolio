# Backup semanal do boot volume. Política própria: as padrão (Bronze/Silver)
# retêm mais de 5 cópias e passariam a cobrar fora do free tier.
resource "oci_core_volume_backup_policy" "boot_weekly" {
  compartment_id = var.compartment_id
  display_name   = "portfolio-boot-weekly"

  # Domingo 03:00 UTC = 00:00 BRT (madrugada de sábado para domingo).
  schedules {
    backup_type       = "INCREMENTAL"
    period            = "ONE_WEEK"
    day_of_week       = "SUNDAY"
    hour_of_day       = 3
    offset_type       = "STRUCTURED"
    time_zone         = "UTC"
    retention_seconds = 2332800 # 27 dias: o mais antigo expira antes do 5º nascer => no máximo 4 cópias (free tier = 5)
  }
}

# Boot volume da VM existente, descoberto via attachment.
data "oci_core_boot_volume_attachments" "portfolio" {
  availability_domain = var.availability_domain
  compartment_id      = var.compartment_id
  instance_id         = oci_core_instance.portfolio.id
}

resource "oci_core_volume_backup_policy_assignment" "boot" {
  # Só o attachment ATTACHED: durante attach/detach pode haver um DETACHING na lista.
  asset_id  = one([for a in data.oci_core_boot_volume_attachments.portfolio.boot_volume_attachments : a.boot_volume_id if a.state == "ATTACHED"])
  policy_id = oci_core_volume_backup_policy.boot_weekly.id
}
