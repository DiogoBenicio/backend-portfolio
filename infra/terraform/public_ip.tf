# IP público reservado da VM (163.176.180.186). Reservado = sobrevive à troca/recriação da VM.
# private_ip_id fica em ignore_changes: a migração para A1 vai reatribuí-lo a outra VNIC.
resource "oci_core_public_ip" "reserved" {
  compartment_id = var.compartment_id
  lifetime       = "RESERVED"
  display_name   = var.public_ip_display_name

  lifecycle {
    prevent_destroy = true
    ignore_changes  = [private_ip_id, defined_tags, freeform_tags]
  }
}
