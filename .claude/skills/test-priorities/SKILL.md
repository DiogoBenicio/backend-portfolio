---
name: test-priorities
description: Definição de prioridades P0–P3 e riscos que puxam P0 no portfólio. Use ao priorizar testes, cenários ou lacunas.
---

# Prioridades

- **P0** — superfície/segurança, rate limit, integridade de dados, cálculo de NPS, roteamento do gateway, regressões já ocorridas. Feliz + infeliz + bordas.
- **P1** — jornadas principais, lógica complexa, integrações. Feliz + erros chave.
- **P2** — secundário, configuração, relatórios. Smoke. **P3** — cosmético.

Nota de risco (prob × impacto, 1–9): 9 → P0; 6–8 → P0/P1; 4–5 → P1/P2; 1–3 → P2/P3. Suba se a falha for difícil de detectar ou recuperar.

**Riscos P0 concretos:** NPS e zonas; validação de score e entrada; ID de clima idempotente e gap-fill (sem duplicar, sem slot futuro); contrato 429 + bloqueio de 1 h (`rate-limit-contract`); sanitização de erro de upstream; rewrite do gateway; janelas de data (sensors 7 dias, populate sem futuro); TLS/renovação; segredos fora do bundle.
