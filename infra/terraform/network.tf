resource "oci_core_vcn" "main" {
  compartment_id = var.compartment_id
  cidr_blocks    = [var.vcn_cidr]
  display_name   = var.vcn_display_name
  dns_label      = var.vcn_dns_label

  lifecycle {
    prevent_destroy = true
    ignore_changes  = [defined_tags, freeform_tags]
  }
}

resource "oci_core_internet_gateway" "main" {
  compartment_id = var.compartment_id
  vcn_id         = oci_core_vcn.main.id
  display_name   = var.internet_gateway_display_name
  enabled        = true

  lifecycle {
    ignore_changes = [defined_tags, freeform_tags]
  }
}

resource "oci_core_route_table" "public" {
  compartment_id = var.compartment_id
  vcn_id         = oci_core_vcn.main.id
  display_name   = var.route_table_display_name

  route_rules {
    destination       = "0.0.0.0/0"
    destination_type  = "CIDR_BLOCK"
    network_entity_id = oci_core_internet_gateway.main.id
  }

  lifecycle {
    ignore_changes = [defined_tags, freeform_tags]
  }
}

locals {
  # Única superfície pública: SSH + HTTP (ACME/redirect) + HTTPS.
  # Descrições iguais às do console (importadas), para o plano não mostrar diff cosmético.
  ingress_tcp_ports = {
    ssh   = { port = 22, source = var.ssh_allowed_cidr, description = null }
    http  = { port = 80, source = "0.0.0.0/0", description = "NGINX" }
    https = { port = 443, source = "0.0.0.0/0", description = "SSL" }
  }
}

resource "oci_core_security_list" "public" {
  compartment_id = var.compartment_id
  vcn_id         = oci_core_vcn.main.id
  display_name   = var.security_list_display_name

  egress_security_rules {
    destination = "0.0.0.0/0"
    protocol    = "all"
    stateless   = false
  }

  dynamic "ingress_security_rules" {
    for_each = local.ingress_tcp_ports
    content {
      description = ingress_security_rules.value.description
      protocol    = "6" # TCP
      source      = ingress_security_rules.value.source
      stateless   = false
      tcp_options {
        min = ingress_security_rules.value.port
        max = ingress_security_rules.value.port
      }
    }
  }

  # ICMP padrão da OCI (path MTU discovery)
  ingress_security_rules {
    protocol  = "1"
    source    = "0.0.0.0/0"
    stateless = false
    icmp_options {
      type = 3
      code = 4
    }
  }

  ingress_security_rules {
    protocol  = "1"
    source    = var.vcn_cidr
    stateless = false
    icmp_options {
      type = 3
    }
  }

  lifecycle {
    ignore_changes = [defined_tags, freeform_tags]
  }
}

resource "oci_core_subnet" "public" {
  compartment_id    = var.compartment_id
  vcn_id            = oci_core_vcn.main.id
  cidr_block        = var.subnet_cidr
  display_name      = var.subnet_display_name
  dns_label         = var.subnet_dns_label
  route_table_id    = oci_core_route_table.public.id
  security_list_ids = [oci_core_security_list.public.id]

  prohibit_public_ip_on_vnic = false

  lifecycle {
    prevent_destroy = true
    ignore_changes  = [defined_tags, freeform_tags, dhcp_options_id]
  }
}
