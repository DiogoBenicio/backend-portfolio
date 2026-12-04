## Context

`WebClientResponseException.getMessage()` e `WebClientRequestException.getMessage()` contêm o método e a URI completa (`GET https://api.openweathermap.org/data/2.5/weather?q=...&appid=<chave>`). Pontos que gravam isso hoje: `GlobalExceptionHandler` (linhas do handler de resposta e de request), `OpenWeatherClientAdapter` (log do windfield), `GetWeatherSensorsService` (gap-fill) e o handler genérico, que grava o stack trace inteiro. Os métodos novos (`move-openweather-key-to-backend`) já sanitizam respostas de erro via `onStatus(..., this::sanitizedError)`, mas não falhas de conexão.

## Goals / Non-Goals

**Goals:** nenhuma ocorrência da chave em log, mesmo em caminhos não previstos; manter status e contexto úteis para diagnóstico.

**Non-Goals:** mudar respostas HTTP, mudar o provedor, centralizar logs.

## Decisions

**D1 — Mascaramento no padrão do Logback como rede de segurança.**
Alternativas: só corrigir cada log; `TurboFilter`/converter customizado em Java; `%replace` no padrão. Escolha: `%replace(%m){'appid=[^&\s"]+','appid=***'}` e `%replace(%wEx){...}` no `logging.pattern.console` do `application.yml` (o profile `docker` herda). Consequências: cobre qualquer classe e stack trace sem código novo; custo de regex por linha é desprezível no volume do portfólio. Se alguém trocar o padrão de log, a proteção some — por isso D2 também existe.

**D2 — Corrigir as fontes.**
`GlobalExceptionHandler` passa a logar `ex.getStatusCode()` (resposta) ou `ex.getCause()` simples nome de classe (request) + `req.getMethod()` + `req.getRequestURI()`. Os métodos antigos do adapter recebem `onStatus(HttpStatusCode::isError, this::sanitizedError)`. Logs de windfield e gap-fill gravam `ex.getClass().getSimpleName()`. Consequências: a mensagem original some dos logs; o status continua chegando ao handler, então as respostas HTTP não mudam.

**D3 — Teste de log com appender em memória.**
Testes capturam a saída com um `ListAppender` do Logback anexado ao logger do handler e verificam ausência da chave; um teste aplica o padrão real (`PatternLayout` com o mesmo `%replace`) a uma mensagem com `appid=` para provar o mascaramento.

Impacto na VM: nenhum.

## Riscos e testes

| Risco | Cat. | P×I | Nota | Mitigação |
|---|---|---|---|---|
| Chave em log por caminho não mapeado | SEC | 2×2 | 4 | D1 mascara tudo |
| Perda de informação de diagnóstico | OPS | 2×1 | 2 | status, tipo e endpoint continuam no log |

| Cenário | Nível | Prioridade |
|---|---|---|
| handler de resposta/request não loga a chave | unit (ListAppender) | P0 |
| padrão do Logback mascara `appid=` em mensagem e stack | unit (PatternLayout) | P0 |
| métodos antigos do adapter sanitizam erro e mantêm status | unit (servidor HTTP mockado) | P1 |
| gap-fill e windfield logam só o tipo | unit | P2 |

## Migration Plan

Deploy normal da weather-api. Rollback: imagem anterior.

## Open Questions

_Nenhuma._
