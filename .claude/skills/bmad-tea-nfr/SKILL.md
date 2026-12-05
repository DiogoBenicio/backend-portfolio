---
name: bmad-tea-nfr
description: Audita evidências de NFR (segurança, desempenho, confiabilidade, manutenibilidade) com PASS/CONCERNS/FAIL. Use com implementação pronta.
---

# Auditoria de NFR

Avalia o que **está implementado e evidenciado**, não o que foi prometido. O relatório vai na resposta; se o escopo é uma change, registre o resumo e as ações na própria change (`design.md`/`tasks.md`). Arquivo separado só se o usuário pedir.

## 1. Contexto e limiares

Defina o escopo (sistema, capability ou change). Para cada domínio, registre o limiar e a fonte (spec, design, skills do serviço). Limiar desconhecido = **UNKNOWN** — e um achado que depende de UNKNOWN é no máximo **CONCERNS**, nunca PASS (ausência de medida não é evidência).

## 2. Evidências por domínio (leia código, configs, testes, CI)

**Segurança** — superfície (só nginx publica portas; APIs sem porta); rate limit 500/300 por IP com `trustProxy: 1`; CORS explícito; validação de entrada (Bean Validation, JSON Schema); erros sem vazamento (sanitização de 5xx no gateway); segredos fora do repo e do bundle (build do nginx falha com `appid=` em `out/`; tiles via `/tiles/owm/*`); rotas destrutivas sem auth (`DELETE /api/nps/responses/:id`, `populate`, `refresh`); headers/CSP/HSTS; TLS e renovação; security list da OCI; `npm audit`.

**Desempenho** — cadeia de timeouts (clientes 8–10 s < gateway→upstream 15 s < nginx read 30 s); cache do frontend (TanStack Query) e do windfield (10 min); paginação (`limit ≤ 100`, history `size ≤ 100`); resumo NPS lendo até 10 000 linhas; limites de memória (soma dos containers vs 1 GB). Sem baseline medido → CONCERNS.

**Confiabilidade** — healthchecks em todos os serviços e `depends_on: service_healthy`; idempotência (ID determinístico, seeds idempotentes); gap-fill degradando para `partial=true`; tratamento de 429/401/404 do provedor; backup do volume `postgres-data` (inexistente → CONCERNS/FAIL); renovação automática do certificado; recriação da VM via Terraform.

**Manutenibilidade** — testes nos quatro serviços e cobertura das áreas P0; ausência de CI (CONCERNS); arquitetura hexagonal respeitada; logs sem dado sensível; convenções das skills de serviço; specs do OpenSpec em dia; infra declarada em Terraform.

## 3. Status

Cada achado recebe um status:
- **PASS** — implementado e atende o limiar, com evidência.
- **CONCERNS** — parcial, fraco, perto do limite ou sem evidência de apoio (baseline, monitoramento, dono). Não bloqueia, exige acompanhamento.
- **FAIL** — ausente, limiar violado ou vulnerabilidade/defeito que tira a confiança.
- **N/A** — não se aplica.

Status do domínio = o pior entre seus achados (N/A nunca decide). Status geral = o pior entre os domínios.

## 4. Relatório

Resumo com status geral e por domínio · para cada domínio, tabela achado → status → evidência (arquivo:linha, comando, saída) → recomendação · itens UNKNOWN e como medi-los · ações priorizadas (FAIL primeiro) com dono sugerido. Correções que mudam comportamento viram change do OpenSpec.
