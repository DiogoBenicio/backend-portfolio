# PM-003: APIs fora do ar por 13 h depois do deploy da v1.4.0 cancelado no meio

> **Blameless.** Este documento descreve sistemas, processos e decisões, não pessoas. Cada fato cita um commit, uma tag, um run do CI ou uma change do OpenSpec. O que o repositório não prova está marcado como "não medido" ou "não registrado".

- **Status:** rascunho (revisão do operador pendente)
- **Serviços afetados:** gateway-api (container parado) e weather-api (chamadas de saída penduradas)
- **Correção publicada em:** 2026-12-09. Restauração manual na VM às 12:20 e 12:30 -0300. Correção definitiva no repositório no commit da release `v1.4.1`.
- **Post-mortem escrito em:** 2026-12-09

## Resumo

O deploy automático da `v1.4.0` estourou o limite de 40 min do job `deploy (OCI)`, porque o build da weather-api com o Spring Boot 4 é lento numa VM de 1/8 OCPU. O cancelamento interrompeu um `docker compose up --build` no meio. O container antigo do gateway já tinha sido removido e o novo ficou criado, sem iniciar. Clima e NPS responderam 502 por cerca de 13 h, até a verificação da manhã. Depois de o gateway ser iniciado, o clima continuou fora: a weather-api da `v1.4.0` não completava nenhuma chamada à OpenWeather nem à Open-Meteo. Ela voltou depois de recriada com `-Djava.net.preferIPv4Stack=true`.

## Impacto

- **Visível para visitantes:** a página abria, mas clima, mapa, sensores, previsão e NPS falhavam (502 e, depois do gateway iniciado, 504 no clima). O `/admin` também não conseguia operar.
- **Janela de exposição:** de 2026-12-08 23:25 -0300 (cancelamento do job no run `48206833883`) a 2026-12-09 12:20 -0300 (NPS) e 12:30 -0300 (clima).
- **Volume afetado:** não medido. O nginx registra as requisições, mas os 502 não foram contados.

## Linha do tempo

| Data/hora | Fato | Evidência |
|---|---|---|
| 2026-12-08 22:40 -0300 | Push da `main` com a release `v1.4.0` (Spring Boot 4 e backup). | `0b14e80`, tag `v1.4.0` |
| 2026-12-08 22:44 -0300 | Todos os jobs de teste e imagem ficam verdes. O job `deploy (OCI)` começa e reconstrói os serviços um a um com `up --build`. | run `48206833883` |
| 2026-12-08 23:25 -0300 | O job atinge `timeout-minutes: 40` e é cancelado durante o passo de rebuild. O gateway fica no estado `Created`. O nginx não é reconstruído e o marcador `.deployed-sha` não é gravado. | run `48206833883` (passo "Atualizar código..." `cancelled`) |
| 2026-12-08 23:26 -0300 | A weather-api `v1.4.0` sobe saudável, mas as chamadas de saída começam a dar `TimeoutException` ou `WebClientRequestException`. Não houve alerta, porque o health não depende de provedores. | logs da weather-api na VM |
| 2026-12-09 12:19 -0300 | Na verificação da manhã: APIs com 502, gateway `Created`, rodapé ainda em `v1.3.0`. | sessão de verificação |
| 2026-12-09 12:20 -0300 | Gateway iniciado com `up -d --no-build`. NPS volta. O clima segue em 504. | — |
| 2026-12-09 12:24 -0300 | Diagnóstico: o host e o container alcançam a OpenWeather em 0,4 s com curl e wget; só o WebClient (Netty 4.2) falha. O mesmo código funciona no ambiente local. A OpenWeather publica AAAA e a VM não tem rota IPv6. | — |
| 2026-12-09 12:30 -0300 | A weather-api é recriada com `-Djava.net.preferIPv4Stack=true` (override temporário). Clima, geocode, previsão e sensores respondem 200. | — |

## Causa raiz

- **Técnica (gateway):** o deploy fazia `docker compose up --build -d <svc>` serviço a serviço. Quando o `up` é interrompido entre remover o container antigo e iniciar o novo, o serviço fica sem container rodando. O limite de 40 min não comportava o build Java do Boot 4 na VM.
- **Técnica (weather-api):** a causa exata não foi isolada. A JVM da `v1.4.0` passou 13 h sem completar nenhuma chamada de saída e voltou depois de recriada com IPv4 forçado. A hipótese mais forte é que o Netty 4.2, trazido pelo Spring Boot 4, tentava endereços IPv6, que a OpenWeather publica e para os quais a VM não tem rota, até estourar o timeout. Um efeito do próprio restart não foi descartado. Não medido.
- **De processo:**
  - Nenhum teste reproduz a rede da produção, que publica AAAA sem rota IPv6. O local e o CI têm outra configuração de DNS e de rede.
  - O smoke pós-deploy não rodou, porque o job foi cancelado antes.
  - Nenhum alerta cobre API respondendo 5xx: o alarme da OCI vigia VM e backup, e não o HTTP.
  - O health check da weather-api não exercita provedores externos.

## Detecção

Pela verificação manual da manhã seguinte, cerca de 13 h depois. O GitHub enviou e-mail do run cancelado, mas um cancelamento não indica que produção ficou quebrada.

## O que funcionou

- Os testes e o Trivy pararam qualquer regressão de código antes do deploy. Toda a suíte estava verde.
- A página estática e o `/admin` continuaram servindo pelo nginx.
- O diagnóstico isolou rapidamente rede contra código, comparando o curl do host, o wget do container e o mesmo build no local.
- O backup diário rodou às 01:30 -0300 sem depender das APIs.

## O que não funcionou

- O cancelamento no meio do `up --build` deixou um serviço sem container.
- O limite do job foi estimado com o build do Boot 3.5.
- Não existe alerta de disponibilidade HTTP.

## Ações

| ID | Ação | Dono | Status | Evidência |
|---|---|---|---|---|
| A1 | Deploy em duas fases: `docker compose build` de todos os serviços com os containers antigos no ar, depois um único `up -d --no-build` | mantenedor | feito | `.github/workflows/ci.yml` na `v1.4.1` |
| A2 | `timeout-minutes` do deploy de 40 para 75 | mantenedor | feito | `.github/workflows/ci.yml` na `v1.4.1` |
| A3 | `-Djava.net.preferIPv4Stack=true` fixo no `JAVA_TOOL_OPTIONS` da weather-api (compose e Dockerfile) | mantenedor | feito | `docker-compose.yml` e `weather-api/Dockerfile` na `v1.4.1` |
| A4 | Alarme de disponibilidade HTTP (health check externo da OCI ou equivalente gratuito) para clima e NPS, com e-mail | mantenedor | aberto | |
| A5 | Smoke de saída da weather-api depois do deploy (uma chamada real ao provedor), falhando o job se der timeout | mantenedor | aberto | |
| A6 | Isolar a causa da falha de saída do Netty 4.2 na VM (subir sem a flag e coletar log DEBUG do reactor-netty) | mantenedor | aberto | |

## Lições

- Um deploy cancelado precisa deixar produção na versão anterior, e não num meio-termo. Separar build de troca garante isso.
- Upgrade de plataforma (Boot 3 → 4) muda rede, DNS e timeouts por baixo. Os testes passam num ambiente que não é o da VM, e só o smoke na produção mostra isso.
- Sem alerta de HTTP, uma queda fora do horário dura até alguém olhar.
