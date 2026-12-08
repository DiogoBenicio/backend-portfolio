# nps-feedback Specification

## Purpose
Coletar avaliações NPS (0–10) dos visitantes do portfólio, calcular o índice NPS com zona de classificação e distribuição de notas, e permitir listar e apagar respostas.

## Requirements

### Requirement: Registro de avaliação
`POST /api/v1/nps/responses` SHALL aceitar `{ score, comment?, name?, page? }` com `score` inteiro de 0 a 10, `comment` até 1000 caracteres, `name` até 100 e `page` de 1 a 100 caracteres (default `portfolio`). `comment` e `name` SHALL passar por `trim()` e, se vazios, ser gravados como nulos. A resposta de sucesso SHALL ser HTTP 201 com a avaliação criada.

#### Scenario: Avaliação válida
- **WHEN** o visitante envia `{ "score": 9, "comment": "  Ótimo  " }`
- **THEN** a resposta é HTTP 201 com `score = 9`, `comment = "Ótimo"` e `page = "portfolio"`

#### Scenario: Nota fracionada ou fora da faixa
- **WHEN** o visitante envia `score = 7.5` ou `score = 11`
- **THEN** a resposta é HTTP 422 e nada é gravado

### Requirement: Cálculo do NPS
`GET /api/v1/nps/summary?page=` SHALL classificar notas 9–10 como promotores, 7–8 como passivos e 0–6 como detratores; calcular `npsScore = round((promotores − detratores) / total × 100)`; devolver a distribuição de 0 a 10 (zeros incluídos) e a zona: `< 0` Crítico, `0–50` Aperfeiçoamento, `51–75` Qualidade, `> 75` Excelência. Sem respostas, `npsScore` SHALL ser 0 e a zona `Sem dados`. Sem `page`, o resumo SHALL considerar todas as páginas e reportar `page = "portfolio"`.

#### Scenario: Mistura de notas
- **WHEN** existem notas 10, 9, 8 e 3
- **THEN** o resumo traz 2 promotores, 1 passivo, 1 detrator, `npsScore = 25` e zona Aperfeiçoamento

#### Scenario: Nenhuma resposta
- **WHEN** a página não tem avaliações
- **THEN** o resumo traz `totalResponses = 0`, `npsScore = 0` e zona `Sem dados`

### Requirement: Limite do resumo
O resumo SHALL considerar no máximo as 10 000 respostas mais recentes e, ao atingir esse limite, SHALL incluir `truncated = true`.

#### Scenario: Volume acima do limite
- **WHEN** existem 12 000 respostas
- **THEN** o resumo usa as 10 000 mais recentes e traz `truncated = true`

### Requirement: Listagem paginada
`GET /api/v1/nps/responses?page=&limit=&offset=` SHALL devolver `{ data, total, limit, offset }` ordenado por data decrescente, com `limit` 1–100 (default 10) e `offset` 0–100000 (default 0).

#### Scenario: Limite acima do permitido
- **WHEN** o cliente envia `limit=500`
- **THEN** a resposta é HTTP 422

### Requirement: Remoção de avaliação
`DELETE /api/v1/nps/responses/:id` SHALL apagar a avaliação e responder 204; id inexistente SHALL responder 404 e id em formato inválido 422. Pelo gateway (`DELETE /api/nps/responses/:id`) a rota SHALL exigir token de administrador; a nps-api interna não valida token.

#### Scenario: Id inexistente
- **WHEN** o administrador apaga um id que não existe
- **THEN** a resposta é HTTP 404 com mensagem "Resposta NPS não encontrada: <id>"

#### Scenario: Remoção sem credencial
- **WHEN** um cliente anônimo chama `DELETE /api/nps/responses/:id` pelo gateway
- **THEN** a resposta é HTTP 401 e a avaliação continua gravada

### Requirement: Documentação e saúde
A nps-api SHALL expor Swagger UI em `/documentation` e `GET /api/v1/health` com `{ status: "ok", timestamp }`, e SHALL aplicar as migrations Prisma pendentes antes de iniciar o servidor.

#### Scenario: Subida com migration nova
- **WHEN** o container sobe com uma migration ainda não aplicada
- **THEN** `prisma migrate deploy` roda antes do servidor escutar a porta 3001
