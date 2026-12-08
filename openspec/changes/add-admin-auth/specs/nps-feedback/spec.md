## MODIFIED Requirements

### Requirement: Remoção de avaliação
`DELETE /api/v1/nps/responses/:id` SHALL apagar a avaliação e responder 204; id inexistente SHALL responder 404 e id em formato inválido 422. Pelo gateway (`DELETE /api/nps/responses/:id`) a rota SHALL exigir token de administrador; a nps-api interna não valida token.

#### Scenario: Id inexistente
- **WHEN** o administrador apaga um id que não existe
- **THEN** a resposta é HTTP 404 com mensagem "Resposta NPS não encontrada: <id>"

#### Scenario: Remoção sem credencial
- **WHEN** um cliente anônimo chama `DELETE /api/nps/responses/:id` pelo gateway
- **THEN** a resposta é HTTP 401 e a avaliação continua gravada
