# Budget de US$ 1/mês na tenancy: avisa antes de qualquer cobrança fora do Always Free.
# compartment_id é a tenancy raiz (budgets só existem nela).
resource "oci_budget_budget" "free_tier" {
  compartment_id = var.compartment_id
  display_name   = "portfolio-free-tier"
  # Sem acento: a API de budget grava acentos como entidades HTML e o plan acusaria diff eterno.
  description  = "Alerta de custo: o portfolio deve ficar em US$ 0 (Always Free)."
  amount       = 1
  reset_period = "MONTHLY"
  target_type  = "COMPARTMENT"
  targets      = [var.compartment_id]
}

resource "oci_budget_alert_rule" "actual" {
  budget_id      = oci_budget_budget.free_tier.id
  display_name   = "gasto-real-100pct"
  type           = "ACTUAL"
  threshold      = 100
  threshold_type = "PERCENTAGE"
  recipients     = var.alert_email
  message        = "Gasto real atingiu o limite do budget do portfólio."
}

resource "oci_budget_alert_rule" "forecast" {
  budget_id      = oci_budget_budget.free_tier.id
  display_name   = "previsao-100pct"
  type           = "FORECAST"
  threshold      = 100
  threshold_type = "PERCENTAGE"
  recipients     = var.alert_email
  message        = "A previsão de gasto do mês ultrapassa o budget do portfólio."
}
