---
name: bmad-tea-automate
description: Gera testes em modo red (ATDD a partir dos cenários do OpenSpec) ou expand (cobertura), roda e corrige. Use para ATDD ou ampliar cobertura.
---

# Automação de Testes

## 1. Modo e alvo

- **red (ATDD)** — antes da implementação: transforma os cenários da spec (`#### Scenario:` em `openspec/changes/<nome>/specs/`) em testes que **falham pelo motivo certo** (funcionalidade ausente, não erro de sintaxe/import).
- **expand** — depois: identifica lacunas de cobertura no código existente e gera testes priorizados.

Pergunte o alvo se não estiver claro (change, capability, arquivo, diretório). Leia o código-alvo e os testes vizinhos para seguir o padrão local. Se houver plano de `bmad-tea-test-design`, use as prioridades dele.

## 2. Estratégia

Para cada alvo/cenário, escolha o **nível mais baixo que prova o comportamento**, sem duplicar cobertura:

Ferramentas e locais por serviço: `service-commands`. Mocke no limite do port/adapter (services com ports/repositório fake, controllers via `fastify.inject`/validação, rotas do gateway com `axios-mock-adapter`). E2E não existe: só proponha Playwright se nenhum nível menor provar a jornada, e pergunte antes.

Priorize P0 → P1 → P2 (`test-priorities`). Cubra caminho feliz e infeliz: contrato `{ status, error, message }`, 400/422 de validação, 404, 429 com `retryAfter`, 502/503/504 de upstream, fronteiras de data e de score.

## 3. Regras de qualidade (Definition of Done de cada teste)

- **Determinístico:** sem `sleep`/timers arbitrários; fake timers para relógio; sem `Math.random()` sem controle; sem `if`/`try-catch` que pule passo ou asserção.
- **Isolado:** sem estado compartilhado mutável sem reset em `beforeEach`/`afterEach`; roda sozinho e em paralelo; limpa o que cria.
- **Explícito:** asserções visíveis no corpo do teste, sobre **valores** (não só tipo ou presença).
- **Focado:** um assunto por teste; `describe` agrupando; nome descreve o comportamento.
- **Rápido e pequeno:** arquivo com menos de 1000 linhas.
- **Dados por factory**, não literais repetidos. UI: `userEvent` em vez de `fireEvent`; seletores por role/label.
- Toda promise aguardada. Nada de rede real (OpenWeather, Open-Meteo, INMET, IBGE) nem banco real em teste unitário — mocke no limite do adaptador/port.

## 4. Rodar e curar

Rode só os arquivos novos (comando por arquivo em `service-commands`).

- **red:** confirme que cada teste falha pela ausência da funcionalidade. Falha por erro do próprio teste → corrija o teste.
- **expand:** cada teste deve passar. Se falhar, classifique: **defeito do teste** (seletor, setup, mock, async) → corrija e rode de novo, até 3 tentativas; **defeito do produto** → não mascare; marque com `test.skip` + comentário explicando e reporte.

## 5. Resumo

Liste: testes criados por arquivo e prioridade, comando para rodar, resultado (verde/vermelho esperado), defeitos de produto encontrados, lacunas que ficaram e por quê. No modo red, registre na change que os testes de aceite existem e o que precisa ser implementado para ficarem verdes.
