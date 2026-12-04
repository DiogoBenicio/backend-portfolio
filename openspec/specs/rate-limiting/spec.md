# rate-limiting Specification

## Purpose
Proteger a VM pequena e as cotas dos provedores externos limitando requisições por IP no gateway, e fazer o frontend respeitar o limite com um bloqueio temporário persistente e um aviso claro ao usuário.

## Requirements

### Requirement: Limites por IP no gateway
O gateway SHALL limitar cada IP a 500 requisições por minuto no total, e SHALL aplicar limite próprio de 300 por minuto a `/api/weather/sensors`, `/api/weather/calendar`, `/api/weather/populate` e `/api/nps/*`. Requisições OPTIONS (preflight) SHALL NÃO consumir os limites próprios. O IP SHALL ser obtido confiando somente no primeiro proxy (Nginx).

#### Scenario: Excesso em rota pesada
- **WHEN** um IP faz a 301ª chamada a `/api/weather/sensors` dentro de um minuto
- **THEN** a resposta é HTTP 429

#### Scenario: X-Forwarded-For forjado
- **WHEN** o cliente envia vários IPs falsos em `X-Forwarded-For`
- **THEN** o limite continua sendo contado pelo IP que o Nginx informou

### Requirement: Contrato da resposta 429
A resposta de limite excedido SHALL ser `{ status: 429, error: "Too Many Requests", message: "Muitas requisições. Aguarde antes de tentar novamente.", retryAfter, retryAfterMs }` com os cabeçalhos `x-ratelimit-limit`, `x-ratelimit-remaining`, `x-ratelimit-reset` e `retry-after`.

#### Scenario: Cabeçalhos presentes
- **WHEN** o limite é excedido
- **THEN** a resposta traz `retry-after` com os segundos até a liberação

### Requirement: Bloqueio no frontend
Ao receber 429 de qualquer cliente de API (ou 500 cuja mensagem contenha "Muitas requisições"), o frontend SHALL emitir o evento `rate-limit`, rejeitar a consulta com `RateLimitError` sem novas tentativas, e bloquear o uso por 1 hora, persistindo o fim do bloqueio em `localStorage['rl-blocked-until']`. Um bloqueio ativo SHALL NÃO ser estendido por novos 429, SHALL sobreviver a recarregamento da página e SHALL expirar sozinho, exibindo contagem regressiva.

#### Scenario: Primeiro 429
- **WHEN** o gateway responde 429 a uma consulta de clima
- **THEN** o modal de limite aparece com contagem regressiva de 1 h e as consultas não são repetidas

#### Scenario: Recarregar durante o bloqueio
- **WHEN** o usuário recarrega a página com bloqueio ainda válido
- **THEN** o bloqueio é restaurado com o tempo restante

#### Scenario: Bloqueio vencido
- **WHEN** o horário salvo já passou
- **THEN** a chave é removida e o uso é liberado
