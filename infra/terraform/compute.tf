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

# ── VM Ampere A1 (migrate-vm-to-ampere-a1) ──
data "oci_core_images" "ubuntu_a1" {
  compartment_id           = var.compartment_id
  operating_system         = "Canonical Ubuntu"
  operating_system_version = "22.04"
  shape                    = "VM.Standard.A1.Flex"
  sort_by                  = "TIMECREATED"
  sort_order               = "DESC"
}

resource "oci_core_instance" "portfolio_a1" {
  compartment_id      = var.compartment_id
  availability_domain = var.availability_domain
  display_name        = var.a1_display_name
  shape               = "VM.Standard.A1.Flex"

  shape_config {
    ocpus         = var.a1_ocpus
    memory_in_gbs = var.a1_memory_in_gbs
  }

  create_vnic_details {
    subnet_id = oci_core_subnet.public.id
    # Sem IP efêmero: o IP reservado é reatribuído no corte (task 3.2).
    assign_public_ip = false
  }

  source_details {
    source_type             = "image"
    source_id               = data.oci_core_images.ubuntu_a1.images[0].id
    boot_volume_size_in_gbs = var.a1_boot_volume_gbs
  }

  metadata = {
    ssh_authorized_keys = var.ssh_public_key
    user_data           = base64encode(file("${path.module}/cloud-init.yaml"))
  }

  agent_config {
    plugins_config {
      name          = "Compute Instance Monitoring"
      desired_state = "ENABLED"
    }
  }

  lifecycle {
    # Imagem "mais recente" muda com o tempo: nunca forçar recriação por isso.
    # Sem prevent_destroy por ora: VM nova, pode ser recriada se algo der errado
    # antes do corte. Adicionar prevent_destroy após o corte (produção).
    ignore_changes = [source_details[0].source_id, metadata, defined_tags, freeform_tags]
  }
}
