# api-gateway Specification

## Purpose
Ser o único caminho do tráfego público até as APIs internas: rotear e reescrever caminhos, propagar rastreabilidade, aplicar CORS, isolar falhas de upstream e expor health e métricas da plataforma.

## Requirements

### Requirement: Roteamento e reescrita
O gateway SHALL encaminhar `/api/weather/health` para `weather-api:8080/actuator/health`, `/api/weather/*` para `weather-api:8080/api/v1/weather/*` e `/api/nps/*` para `nps-api:3001/api/v1/nps/*`, preservando método, query string e corpo. Caminho sem regra SHALL responder 404 `{ status: 404, error: "Not Found", message }`. Barra final SHALL ser ignorada.

#### Scenario: Consulta de clima
- **WHEN** chega `GET /api/weather/current?city=Natal`
- **THEN** o gateway chama `GET http://weather-api:8080/api/v1/weather/current?city=Natal` e devolve status e corpo do upstream

#### Scenario: Rota desconhecida
- **WHEN** chega `GET /api/inexistente`
- **THEN** a resposta é HTTP 404 com mensagem em pt-BR

### Requirement: Cabeçalhos repassados
Ao encaminhar, o gateway SHALL enviar somente `content-type` do cliente e SHALL acrescentar `x-request-id` (UUID novo), `x-forwarded-for` (cadeia existente + IP do cliente) e `x-forwarded-by: api-gateway`. Da resposta do upstream SHALL repassar somente `content-type`.

#### Scenario: Cookie do cliente
- **WHEN** o browser envia um cookie para `/api/nps/summary`
- **THEN** o cookie não é repassado à nps-api

### Requirement: Isolamento de falhas do upstream
O gateway SHALL usar timeout de 15 s por chamada e mapear: conexão recusada/host não encontrado/conexão resetada → 503; timeout → 504; outra falha → 502. Resposta 5xx do upstream sem `application/json` SHALL ser substituída por `{ error: "Service Error", message: "Erro interno no serviço de destino" }`.

#### Scenario: weather-api fora do ar
- **WHEN** o container da weather-api está parado
- **THEN** `/api/weather/current` responde HTTP 503 com "Serviço interno indisponível"

#### Scenario: Página HTML de erro
- **WHEN** o upstream responde 500 com corpo HTML
- **THEN** o cliente recebe HTTP 500 com o corpo JSON sanitizado, sem o HTML

### Requirement: CORS
O gateway SHALL aceitar somente as origens listadas em `CORS_ORIGINS` (métodos GET, POST, PUT, DELETE, OPTIONS; cabeçalho `Content-Type`; credenciais habilitadas). A nps-api SHALL aceitar somente o gateway como origem.

#### Scenario: Origem não listada
- **WHEN** uma página de outro domínio faz `fetch` para `/api/nps/summary`
- **THEN** a resposta não traz `Access-Control-Allow-Origin` para essa origem

### Requirement: Health checks
O gateway SHALL responder `GET /health` e `GET /api/health` com `{ status: "ok", service: "gateway-api", timestamp }`, e `GET /api/v1/health` com o mesmo corpo mais `upstream.nps` = `ok` ou `down` (checagem com timeout de 5 s).

#### Scenario: nps-api fora
- **WHEN** a nps-api não responde
- **THEN** `/api/v1/health` responde HTTP 200 com `upstream.nps = "down"`

### Requirement: Métricas da plataforma
`GET /api/metrics` SHALL devolver métricas do host (plataforma, CPU, load average, memória, uptime), do processo Node (heap, RSS, uptime, versão) e do disco raiz; se o disco não puder ser lido, `disk` SHALL ser `null` sem falhar a requisição.

#### Scenario: statfs indisponível
- **WHEN** a leitura do disco falha
- **THEN** a resposta é HTTP 200 com `disk = null`

### Requirement: Sem autenticação ativa
O gateway SHALL NÃO exigir autenticação em nenhuma rota hoje. Introduzir autenticação SHALL exigir uma change do OpenSpec que cubra gateway, frontend e CORS.

#### Scenario: Chamada anônima
- **WHEN** um cliente sem credenciais chama `/api/nps/summary`
- **THEN** a requisição é atendida normalmente
