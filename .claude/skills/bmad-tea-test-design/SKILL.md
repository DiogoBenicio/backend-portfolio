---
name: bmad-tea-test-design
description: Plano de testes baseado em risco para uma change do OpenSpec (vai no design.md/tasks.md) ou para o sistema. Use ao desenhar o plano de testes.
---

# Test Design

Produz um plano de testes baseado em risco, em pt-BR. **Não cria documento solto:** em modo change, o resultado vai para a própria change; em modo sistema, é devolvido na resposta (arquivo só se o usuário pedir).

## 1. Modo e contexto

- **Sistema** — o produto todo (arquitetura, NFRs, estratégia geral). Leia `openspec/specs/`, `docker-compose.yml`, `nginx/`, `infra/terraform/`.
- **Change/capability** — uma change em `openspec/changes/<nome>/` (proposal, specs, design, tasks) ou uma capability em `openspec/specs/<cap>/`.
- Levante os testes existentes da área (locais em `service-commands`) para não duplicar cobertura.

## 2. Riscos e testabilidade

Para cada risco: categoria (`SEC`, `DATA`, `BUS`, `PERF`, `OPS`, `TECH`), descrição, **probabilidade** (1 improvável · 2 possível · 3 provável) × **impacto** (1 menor · 2 degradado · 3 crítico) = **nota 1–9**, mitigação e dono.

| Nota | Ação | Efeito no gate |
|------|------|----------------|
| 9 | BLOCK | FAIL automático até resolver |
| 6–8 | MITIGATE | CONCERNS no gate; exige mitigação com dono |
| 4–5 | MONITOR | acompanhar |
| 1–3 | DOCUMENT | só registro |

Aponte problemas de **testabilidade**: dependências difíceis de isolar (OpenWeather, Open-Meteo, INMET, `os`/`statfs`), estado global (cache do windfield, `localStorage`), ausência de seams, dados sem factory, relógio real (`Instant.now()`, `LocalDate.now()`, `Date.now()`).

## 3. Plano de cobertura

Para cada requisito/cenário da spec, defina cenários de teste com ID (`<cap>-<nível>-<nnn>`), **nível** e **prioridade**:

**Nível (o mais baixo que prova o comportamento; sem cobertura duplicada):**
- Unit — lógica pura, validadores, cálculos, tratamento de erro lógico.
- Integração — rotas, controllers, banco, contratos de API, adaptadores (provedores externos mockados).
- E2E — jornadas críticas do usuário e erro visível na UI.

**Prioridade:** P0–P3 e mapeamento nota → prioridade conforme `test-priorities`.

## 4. Saída

- **Modo change:** seção **"Riscos e testes"** no `design.md` (matriz de riscos + tabela cenário → nível → prioridade) e tarefas de teste no `tasks.md`. Para P0, a tarefa de ATDD (`bmad-tea-automate` modo red) vem antes da implementação. Change pequena: 3 a 5 linhas de risco bastam.
- **Modo sistema:** resposta com resumo e escopo · fora de escopo · matriz de riscos (ordenada por nota) · plano de cobertura (tabela cenário → nível → prioridade → requisito) · ordem de execução (P0 primeiro) · dados de teste e factories necessários · NFRs e como verificá-los · critérios de entrada/saída · riscos abertos e perguntas. Ao terminar, sugira `bmad-tea-automate` para gerar os testes.
