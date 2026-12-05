# Recursos criados à mão no console da OCI, trazidos para o state.
# Depois do primeiro `terraform apply` (que só registra o import), estes blocos
# podem continuar aqui sem efeito ou ser removidos.

import {
  to = oci_core_vcn.main
  id = var.vcn_id
}

import {
  to = oci_core_internet_gateway.main
  id = var.internet_gateway_id
}

import {
  to = oci_core_route_table.public
  id = var.route_table_id
}

import {
  to = oci_core_security_list.public
  id = var.security_list_id
}

import {
  to = oci_core_subnet.public
  id = var.subnet_id
}

import {
  to = oci_core_instance.portfolio
  id = var.instance_id
}

import {
  to = oci_core_public_ip.reserved
  id = var.public_ip_id
}
