variable "region" {
  description = "Região OCI da produção."
  type        = string
  default     = "sa-saopaulo-1"
}

variable "oci_profile" {
  description = "Perfil do ~/.oci/config usado pelo provider."
  type        = string
  default     = "DEFAULT"
}

variable "compartment_id" {
  description = "OCID do compartment (hoje a tenancy raiz)."
  type        = string
}

variable "availability_domain" {
  description = "AD da instância."
  type        = string
  default     = "rmeJ:SA-SAOPAULO-1-AD-1"
}

# ── OCIDs dos recursos existentes (preenchidos por scripts/discover.sh) ──
variable "instance_id" { type = string }
variable "vcn_id" { type = string }
variable "subnet_id" { type = string }
variable "internet_gateway_id" { type = string }
variable "route_table_id" { type = string }
variable "security_list_id" { type = string }

# ── Atributos da rede/VM (conferidos contra o estado real no import) ──
variable "vcn_cidr" {
  type    = string
  default = "10.0.0.0/16"
}

variable "subnet_cidr" {
  type    = string
  default = "10.0.1.0/24"
}

variable "vcn_display_name" { type = string }
variable "subnet_display_name" { type = string }
variable "internet_gateway_display_name" { type = string }
variable "route_table_display_name" { type = string }
variable "security_list_display_name" { type = string }
variable "vcn_dns_label" {
  type    = string
  default = null
}
variable "subnet_dns_label" {
  type    = string
  default = null
}

variable "instance_display_name" {
  type    = string
  default = "Portfolio"
}

variable "instance_shape" {
  description = "Always Free AMD micro. Trocar de shape recria a VM: só via change."
  type        = string
  default     = "VM.Standard.E2.1.Micro"
}

variable "ssh_allowed_cidr" {
  description = "Origem permitida na porta 22. Restrinja ao seu IP quando possível."
  type        = string
  default     = "0.0.0.0/0"
}

variable "alert_email" {
  description = "E-mail que recebe alertas de budget e de monitoramento."
  type        = string
  sensitive   = true

  validation {
    condition     = can(regex("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$", var.alert_email))
    error_message = "alert_email deve ser um endereço de e-mail válido."
  }
}

# ── IP público reservado (import) ──
variable "public_ip_id" {
  description = "OCID do IP público reservado (oci network public-ip get --public-ip-address <ip>)."
  type        = string
}

variable "public_ip_display_name" {
  description = "display_name atual do IP reservado (gerado pelo discover.sh; precisa bater com o real para não gerar update)."
  type        = string
  default     = "Portifólio"
}

# ── VM Ampere A1 (migrate-vm-to-ampere-a1) ──
variable "a1_display_name" {
  type    = string
  default = "portfolio-a1"
}

variable "a1_ocpus" {
  description = "OCPUs da A1 (limite Always Free: 2). Começa em 1 por falta de capacidade em sa-saopaulo-1; resize in-place depois."
  type        = number
  default     = 1
}

variable "a1_memory_in_gbs" {
  description = "Memória da A1 em GB (limite Always Free: 12). Começa em 6 por falta de capacidade; resize in-place depois."
  type        = number
  default     = 6
}

variable "a1_boot_volume_gbs" {
  description = "Boot volume da A1. E2 (100 GB) + A1 (50 GB) <= 200 GB do free tier."
  type        = number
  default     = 50
}

variable "ssh_public_key" {
  description = "Chave pública SSH autorizada na VM A1 (vem do terraform.tfvars, não versionado)."
  type        = string
}
