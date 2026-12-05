#!/usr/bin/env bash
# Descobre os OCIDs/atributos reais da rede a partir da instância e gera terraform.tfvars.
# Requer OCI CLI configurado (oci setup config). Somente leitura na OCI.
#
# Uso: ./discover.sh [instance_ocid]
set -euo pipefail
cd "$(dirname "$0")"

INSTANCE_ID="${1:-ocid1.instance.oc1.sa-saopaulo-1.antxeljrhagbyoacivsayrntjqebnjlkl3zrbv5hyzjakoyjicpxjttv366a}"
OCI="${OCI_BIN:-oci}"
q() { "$OCI" "$@" --raw-output; }

COMPARTMENT=$(q compute instance get --instance-id "$INSTANCE_ID" --query 'data."compartment-id"')
VNIC_ID=$(q compute instance list-vnics --instance-id "$INSTANCE_ID" --compartment-id "$COMPARTMENT" --query 'data[0].id')
SUBNET_ID=$(q network vnic get --vnic-id "$VNIC_ID" --query 'data."subnet-id"')
PUBLIC_IP_JSON=$("$OCI" network public-ip get --public-ip-address "$(q network vnic get --vnic-id "$VNIC_ID" --query 'data."public-ip"')")
SUBNET_JSON=$("$OCI" network subnet get --subnet-id "$SUBNET_ID")
VCN_ID=$(jq -r '.data."vcn-id"' <<<"$SUBNET_JSON")
RT_ID=$(jq -r '.data."route-table-id"' <<<"$SUBNET_JSON")
SL_COUNT=$(jq -r '.data."security-list-ids" | length' <<<"$SUBNET_JSON")
SL_ID=$(jq -r '.data."security-list-ids"[0]' <<<"$SUBNET_JSON")
VCN_JSON=$("$OCI" network vcn get --vcn-id "$VCN_ID")
IGW_JSON=$("$OCI" network internet-gateway list --compartment-id "$COMPARTMENT" --vcn-id "$VCN_ID" --query 'data[0]')
RT_NAME=$(q network route-table get --rt-id "$RT_ID" --query 'data."display-name"')
SL_NAME=$(q network security-list get --security-list-id "$SL_ID" --query 'data."display-name"')

LIFETIME=$(jq -r '.data.lifetime' <<<"$PUBLIC_IP_JSON")
if [ "$LIFETIME" != "RESERVED" ]; then
  echo "ERRO: IP público da VNIC é $LIFETIME, não RESERVED; o import em public_ip.tf faria replace." >&2
  exit 1
fi

# Preserva valores preenchidos à mão (alert_email, ssh_allowed_cidr) antes de sobrescrever.
MANUAL=""
if [ -f terraform.tfvars ]; then
  cp terraform.tfvars terraform.tfvars.bak
  MANUAL=$(grep -E '^[[:space:]]*(alert_email|ssh_allowed_cidr)[[:space:]]*=' terraform.tfvars || true)
fi
[ -z "$MANUAL" ] && MANUAL='# alert_email = "voce@exemplo.com"  # obrigatório: preencher antes do plan'

[ "$SL_COUNT" -gt 1 ] && echo "AVISO: subnet tem $SL_COUNT security lists; só a primeira foi mapeada." >&2

hcl() { if [ "$1" = "null" ] || [ -z "$1" ]; then echo null; else printf '"%s"' "$1"; fi; }

cat > terraform.tfvars <<TFV
# Gerado por discover.sh em $(date -u +%Y-%m-%dT%H:%MZ). Não versionar.
compartment_id = "$COMPARTMENT"

instance_id         = "$INSTANCE_ID"
vcn_id              = "$VCN_ID"
subnet_id           = "$SUBNET_ID"
internet_gateway_id = "$(jq -r '.id' <<<"$IGW_JSON")"
route_table_id      = "$RT_ID"
security_list_id    = "$SL_ID"

vcn_cidr                      = "$(jq -r '.data."cidr-blocks"[0]' <<<"$VCN_JSON")"
subnet_cidr                   = "$(jq -r '.data."cidr-block"' <<<"$SUBNET_JSON")"
vcn_display_name              = "$(jq -r '.data."display-name"' <<<"$VCN_JSON")"
subnet_display_name           = "$(jq -r '.data."display-name"' <<<"$SUBNET_JSON")"
internet_gateway_display_name = "$(jq -r '."display-name"' <<<"$IGW_JSON")"
route_table_display_name      = "$RT_NAME"
security_list_display_name    = "$SL_NAME"
vcn_dns_label                 = $(hcl "$(jq -r '.data."dns-label"' <<<"$VCN_JSON")")
subnet_dns_label              = $(hcl "$(jq -r '.data."dns-label"' <<<"$SUBNET_JSON")")
public_ip_id                  = "$(jq -r '.data.id' <<<"$PUBLIC_IP_JSON")"
public_ip_display_name        = "$(jq -r '.data."display-name"' <<<"$PUBLIC_IP_JSON")"

# Valores manuais (preservados do tfvars anterior; backup em terraform.tfvars.bak)
$MANUAL
TFV

echo "terraform.tfvars gerado. Regras atuais da security list (compare com network.tf):"
"$OCI" network security-list get --security-list-id "$SL_ID" \
  --query 'data."ingress-security-rules"[].{proto:protocol,src:source,tcp:"tcp-options"."destination-port-range"}' --output table
