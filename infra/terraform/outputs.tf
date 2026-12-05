output "instance_public_ip" {
  description = "IP público da VM (DNS do domínio aponta para ele)."
  value       = oci_core_instance.portfolio.public_ip
}

output "instance_private_ip" {
  value = oci_core_instance.portfolio.private_ip
}

output "instance_state" {
  value = oci_core_instance.portfolio.state
}

output "a1_private_ip" {
  description = "IP privado da VM A1 (alvo do corte do IP reservado)."
  value       = oci_core_instance.portfolio_a1.private_ip
}

output "a1_state" {
  value = oci_core_instance.portfolio_a1.state
}
