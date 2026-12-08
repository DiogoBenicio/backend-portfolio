resource "oci_core_instance" "portfolio" {
  compartment_id      = var.compartment_id
  availability_domain = var.availability_domain
  display_name        = var.instance_display_name
  shape               = var.instance_shape

  create_vnic_details {
    subnet_id        = oci_core_subnet.public.id
    assign_public_ip = true
  }

  source_details {
    source_type = "image"
    # source_id real vem do import; ignorado abaixo para nunca forçar recriação.
    source_id = "placeholder-ignored"
  }

  lifecycle {
    prevent_destroy = true
    # Atributos definidos só na criação: mudá-los recriaria a VM (troca o IP público
    # e derruba o site). Alterações reais passam por change do OpenSpec.
    ignore_changes = [
      source_details,
      create_vnic_details,
      metadata,
      extended_metadata,
      defined_tags,
      freeform_tags,
      agent_config,
      availability_config,
      instance_options,
      launch_options,
      fault_domain,
    ]
  }
}
