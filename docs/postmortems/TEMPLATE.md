# PM-NNN: título curto do incidente

> **Blameless.** Escreva sobre sistemas, processos e decisões, nunca sobre pessoas. A pergunta é "o que no sistema permitiu isso?", não "quem errou?". Cada fato da linha do tempo cita um commit, uma tag ou uma change do OpenSpec. O que o repositório não prova fica escrito como "não medido" (dado que nunca foi coletado) ou "não registrado" (dado que pode ter existido, mas não ficou no repositório), sem estimativa.

- **Status:** rascunho · revisado
- **Serviços afetados:** …
- **Correção publicada em:** AAAA-MM-DD (commit, tag)
- **Post-mortem escrito em:** AAAA-MM-DD (prazo: até 7 dias corridos depois da correção publicada)

## Resumo

Duas a quatro frases: o que quebrou, quem percebeu o efeito, quanto tempo durou e como foi corrigido.

## Impacto

- **Visível para visitantes:** …
- **Janela de exposição:** de AAAA-MM-DD (commit/tag) a AAAA-MM-DD (commit/tag).
- **Volume afetado:** número, ou "não medido".

## Linha do tempo

Datas com fuso (`-0300`). Uma linha por fato, sempre com a evidência.

| Data/hora | Fato | Evidência |
|---|---|---|
| AAAA-MM-DD HH:MM -0300 | … | `abc1234` |

## Causa raiz

- **Técnica:** o mecanismo exato que produziu o comportamento errado.
- **De processo:** por que testes, revisão ou monitoramento não pegaram antes.

## Detecção

Como o problema foi notado (teste, revisão, alerta, usuário) e quanto tempo depois de entrar em produção.

## O que funcionou

- …

## O que não funcionou

- …

## Ações

Status `feito` ou `aberto`. Ação `feito` cita a evidência (commit, change ou arquivo). Toda ação `aberto` conta no índice. Não use `|` dentro das células.

| ID | Ação | Dono | Status | Evidência |
|---|---|---|---|---|
| A1 | … | mantenedor | aberto | |

## Lições

- …
