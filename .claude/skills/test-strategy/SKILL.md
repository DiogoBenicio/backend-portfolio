---
name: test-strategy
description: Mapa fase do OpenSpec → skill de qualidade BMAD (test-design, ATDD, review, NFR, gate). Use para decidir que abordagem de teste seguir.
---

# Estratégia de testes (OpenSpec + camada de qualidade BMAD)

O OpenSpec é o fluxo de planejamento (proposal → specs → design → tasks → apply → archive); os cenários `#### Scenario:` são os critérios de aceite. Do BMAD usamos **só as skills de qualidade**, encaixadas nas fases. Nada de PRD, épico, story ou documento solto: a saída vai para a própria change.

| Fase OpenSpec | Skill | Saída |
|---|---|---|
| propose (toca risco P0) | `bmad-tea-test-design` | "Riscos e testes" no `design.md` + tarefas de teste no `tasks.md` |
| apply, antes do código P0 | `bmad-tea-automate` modo red | testes de aceite falhando |
| apply, depois | `bmad-tea-automate` modo expand | cobertura |
| revisão | `reviewer` (edge-case + adversarial + security) · `bmad-tea-test-review` | achados triados |
| antes de archive/release | `bmad-tea-nfr` → `bmad-tea-trace` | gate PASS/CONCERNS/FAIL |

Princípios: risco decide prioridade (`test-priorities`); nível mais baixo que prova o comportamento; flakiness é dívida crítica. Locais e comandos: `service-commands`.
