## ADDED Requirements

### Requirement: Limite estrito de login
O gateway SHALL limitar `POST /api/auth/login` a 5 requisições por minuto por IP, com o contrato 429 padrão, e SHALL limitar `/api/auth/refresh` e `/api/auth/logout` a 30 por minuto por IP. OPTIONS SHALL NÃO consumir esses limites.

#### Scenario: Força bruta
- **WHEN** um IP faz a 6ª tentativa de login dentro de um minuto
- **THEN** a resposta é HTTP 429 com `retryAfter` e nenhuma senha é verificada

## MODIFIED Requirements

### Requirement: Bloqueio no frontend
Ao receber 429 do rate limit do gateway (ou 500 com "Muitas requisições"), o frontend SHALL emitir `rate-limit`, rejeitar a consulta com `RateLimitError` sem novas tentativas e bloquear o uso por 1 hora, com o fim em `localStorage['rl-blocked-until']`. O bloqueio SHALL NÃO ser estendido, SHALL sobreviver a recarregamento e SHALL expirar sozinho com contagem regressiva. O 429 de `/api/auth/*` SHALL NÃO acionar o bloqueio.

#### Scenario: Primeiro 429
- **WHEN** o gateway responde 429 a uma consulta de clima
- **THEN** o modal de limite aparece com contagem regressiva de 1 h e as consultas não são repetidas

#### Scenario: Recarregar durante o bloqueio
- **WHEN** o usuário recarrega a página com bloqueio ainda válido
- **THEN** o bloqueio é restaurado com o tempo restante

#### Scenario: Bloqueio vencido
- **WHEN** o horário salvo já passou
- **THEN** a chave é removida e o uso é liberado

#### Scenario: Login excedeu o limite
- **WHEN** o gateway responde 429 a `/api/auth/login`
- **THEN** a tela de login mostra o tempo de espera e o restante do site continua utilizável, sem `rl-blocked-until`
