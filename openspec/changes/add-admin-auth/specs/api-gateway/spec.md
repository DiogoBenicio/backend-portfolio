## REMOVED Requirements

### Requirement: Sem autenticação ativa
**Reason**: Passa a existir autenticação de administrador no gateway, coberta pela capability `admin-auth`.
**Migration**: Rotas de leitura e o envio de avaliação continuam públicos; rotas de escrita e custo exigem token conforme `admin-auth`.

## MODIFIED Requirements

### Requirement: CORS
O gateway SHALL aceitar somente as origens listadas em `CORS_ORIGINS` (métodos GET, POST, PUT, DELETE, OPTIONS; cabeçalhos `Content-Type` e `Authorization`; credenciais habilitadas). A nps-api SHALL aceitar somente o gateway como origem.

#### Scenario: Origem não listada
- **WHEN** uma página de outro domínio faz `fetch` para `/api/nps/summary`
- **THEN** a resposta não traz `Access-Control-Allow-Origin` para essa origem

#### Scenario: Preflight com Authorization
- **WHEN** uma origem listada envia preflight para `DELETE /api/nps/responses/:id` com `Authorization`
- **THEN** a resposta permite o cabeçalho e credenciais
