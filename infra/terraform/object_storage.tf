# Backup lógico diário do Postgres (change add-postgres-backup-restore).
# Bucket privado + lifecycle + acesso por instance principal com permissão mínima.
# Nenhum segredo: a VM autentica pelo dynamic group; nada de chave S3 ou de API.

data "oci_objectstorage_namespace" "this" {
  compartment_id = var.compartment_id
}

resource "oci_objectstorage_bucket" "pg_backups" {
  compartment_id = var.compartment_id
  namespace      = data.oci_objectstorage_namespace.this.namespace
  name           = var.backup_bucket_name
  access_type    = "NoPublicAccess"
  storage_tier   = "Standard"
  versioning     = "Disabled"

  # Criptografia em repouso: chave gerenciada pela Oracle (padrão). Sem criptografia do lado do cliente (design D7).

  lifecycle {
    prevent_destroy = true
  }
}

# Retenção por idade: 7 diários e 4 semanais (pode sobrar 1 objeto a mais por algumas horas).
resource "oci_objectstorage_object_lifecycle_policy" "pg_backups" {
  namespace = data.oci_objectstorage_namespace.this.namespace
  bucket    = oci_objectstorage_bucket.pg_backups.name

  rules {
    name        = "expira-daily"
    action      = "DELETE"
    is_enabled  = true
    time_amount = var.backup_daily_retention_days
    time_unit   = "DAYS"
    target      = "objects"

    object_name_filter {
      inclusion_prefixes = ["daily/"]
    }
  }

  rules {
    name        = "expira-weekly"
    action      = "DELETE"
    is_enabled  = true
    time_amount = var.backup_weekly_retention_days
    time_unit   = "DAYS"
    target      = "objects"

    object_name_filter {
      inclusion_prefixes = ["weekly/"]
    }
  }

  # O serviço só executa o lifecycle depois da policy de serviço.
  depends_on = [oci_identity_policy.objectstorage_lifecycle]
}

# Dynamic group = só a VM do portfólio (regra por OCID da instância, mais estreita que por compartment).
# Recurso do tenancy: revisar o plan com cuidado; tenancy com Identity Domains pode exigir o domínio Default.
resource "oci_identity_dynamic_group" "portfolio_vm" {
  compartment_id = var.compartment_id # tenancy raiz
  name           = "portfolio-vm"
  description    = "VM do portfólio (instance principal para o backup do Postgres)."
  matching_rule  = "ANY {instance.id = '${oci_core_instance.portfolio.id}'}"
}

# Permissão mínima da VM: criar, ler e inspecionar objetos SÓ neste bucket. Sem OBJECT_DELETE
# nem OBJECT_OVERWRITE: VM comprometida não apaga nem troca o histórico (a expiração é do serviço).
resource "oci_identity_policy" "pg_backups_vm" {
  compartment_id = var.compartment_id
  name           = "portfolio-pg-backups-vm"
  description    = "VM do portfólio escreve e lê backups do Postgres, sem delete."
  statements = [
    "Allow dynamic-group ${oci_identity_dynamic_group.portfolio_vm.name} to manage objects in compartment id ${var.compartment_id} where all {target.bucket.name = '${var.backup_bucket_name}', any {request.permission = 'OBJECT_CREATE', request.permission = 'OBJECT_READ', request.permission = 'OBJECT_INSPECT'}}",
    # rclone consulta o bucket antes de listar/enviar.
    "Allow dynamic-group ${oci_identity_dynamic_group.portfolio_vm.name} to read buckets in compartment id ${var.compartment_id} where target.bucket.name = '${var.backup_bucket_name}'",
  ]
}

# O Object Storage da região precisa de permissão para executar o lifecycle (apagar por idade).
resource "oci_identity_policy" "objectstorage_lifecycle" {
  compartment_id = var.compartment_id
  name           = "portfolio-objectstorage-lifecycle"
  description    = "Permite ao serviço Object Storage aplicar a lifecycle policy do bucket de backups."
  statements = [
    "Allow service objectstorage-${var.region} to manage object-family in compartment id ${var.compartment_id}",
  ]
}
