terraform {
  required_version = ">= 1.6"

  required_providers {
    oci = {
      source  = "oracle/oci"
      version = "~> 7.0"
    }
  }
  # State local (terraform.tfstate, fora do git). Backend remoto é decisão futura.
}

provider "oci" {
  region              = var.region
  config_file_profile = var.oci_profile # lê ~/.oci/config (oci setup config)
}
