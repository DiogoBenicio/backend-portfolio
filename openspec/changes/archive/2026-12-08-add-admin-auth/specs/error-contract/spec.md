## ADDED Requirements

### Requirement: Erros de autenticação
Falhas de autenticação do gateway SHALL usar o envelope `{ status, error, message }` em pt-BR: 401 `Unauthorized` para credencial ausente, expirada ou incorreta, 403 `Forbidden` para token inválido, 503 `Service Unavailable` para autenticação não configurada. A resposta SHALL NÃO conter o token, o hash da senha, o `JWT_SECRET` nem o motivo técnico da verificação.

#### Scenario: Token inválido
- **WHEN** o token tem assinatura incorreta
- **THEN** a resposta é `{ status: 403, error: "Forbidden", message: "Token inválido" }` sem detalhes da biblioteca de JWT

#### Scenario: Segredos fora dos logs
- **WHEN** o login falha ou um refresh é reutilizado
- **THEN** o log do gateway não contém senha, token, cookie nem hash
