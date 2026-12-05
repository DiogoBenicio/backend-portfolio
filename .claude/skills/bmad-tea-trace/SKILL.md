---
name: bmad-tea-trace
description: Matriz cenário do OpenSpec → teste e decisão de quality gate (PASS/CONCERNS/FAIL/WAIVED). Use antes de archive ou release.
---

# Rastreabilidade e Gate

O resultado vai na resposta (arquivo só se o usuário pedir). Lacunas viram tarefas no `tasks.md` da change correspondente.

## Fase 1 — Matriz de cobertura

1. **Requisitos:** extraia os requisitos e cenários (`### Requirement:` / `#### Scenario:`) da change (`openspec/changes/<nome>/specs/`) ou das capabilities (`openspec/specs/<cap>/spec.md`). Atribua prioridade P0–P3 a cada um (`test-priorities`, ou o plano de `bmad-tea-test-design` se existir).
2. **Testes:** descubra os testes relacionados (locais em `service-commands`) (por nome, rota, função, mensagem de erro). Se puder, rode-os para confirmar que passam.
3. **Mapeie** cada cenário aos testes que o provam, com a cobertura:
   - **FULL** — todos os aspectos do cenário provados no nível adequado, incluindo o caminho infeliz relevante.
   - **PARTIAL** — parte provada. **UNIT-ONLY** / **INTEGRATION-ONLY** — só em um nível quando o cenário exige outro. **NONE** — sem teste.
   Mapeie também no sentido inverso: testes que não provam nenhum requisito.
4. **Lacunas:** crítica = cenário P0 abaixo de FULL; alta = P1 abaixo de FULL. Para cada uma, sugira o teste que falta (nível e arquivo).

Estatísticas: total e % FULL geral e por prioridade (arredonde para baixo; compare limiares pelas contagens inteiras).

## Fase 2 — Decisão de gate

Política padrão: P0 = 100%, P1 meta 90% e mínimo 80%, geral mínimo 80%. Aplique em ordem:

1. P0 abaixo de 100% → **FAIL**.
2. Geral abaixo de 80% → **FAIL**.
3. P1 abaixo de 80% → **FAIL**.
4. P1 ≥ 90% → **PASS**.
5. P1 entre 80% e 90% → **CONCERNS**.

Ajustes: sem requisitos P1, trate P1 como 100%. Testes que falham na execução rebaixam PASS para CONCERNS. Risco de nota 9 aberto (do test-design) → FAIL; nota 6–8 sem mitigação → no máximo CONCERNS.

**WAIVED:** só quando o usuário registrar uma dispensa explícita com justificativa, aprovador e prazo. A dispensa é reportada ao lado da decisão derivada — nunca altera o cálculo.

## Relatório

Decisão e justificativa (com os números) · estatísticas por prioridade · matriz cenário → testes → cobertura · lacunas críticas e altas com o teste sugerido · testes órfãos · próximos passos (ex.: `bmad-tea-automate` para fechar lacunas).
