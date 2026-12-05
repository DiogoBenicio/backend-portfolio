---
name: architecture-design
description: Princípios e invariantes de arquitetura e formato de decisão do design.md. Use ao escrever design.md ou comparar alternativas.
---

# Design de arquitetura

## Princípios

- Tecnologia consolidada e sem graça; questione dependência nova (a VM tem 1 GB de RAM).
- Regra de três antes de abstrair.
- O portfólio demonstra padrões: hexagonal na weather-api e na nps-api, SOA em camadas no gateway. Não misture estilos dentro de um serviço.
- Responda com trade-offs, não com sentenças.
- Invariantes: Nginx é o único entry point; o frontend só fala com `/api/*`; o gateway é o único caminho até as APIs (rate limit, CORS, sanitização); APIs sem porta exposta; domínio sem framework; IDs de clima determinísticos; segredos fora do repositório e do bundle.

## Registrar decisões no `design.md`

Leia proposal e specs da change em `openspec/changes/<nome>/`. Cada decisão numerada (D1, D2…) com: contexto · alternativas consideradas · escolha · consequências (incluindo memória, operação na OCI e impacto em outros serviços).

## Avaliar uma decisão

Liste 2–3 opções com trade-offs explícitos (custo, risco, operação, reversibilidade) e recomende uma. Para crítica mais funda, faça um **pre-mortem** ("deu errado em produção daqui a 6 meses: por quê?") e aplique `bmad-review-adversarial-general`.
