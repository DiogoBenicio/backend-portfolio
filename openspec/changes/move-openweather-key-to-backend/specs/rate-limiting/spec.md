## ADDED Requirements

### Requirement: Limite para consultas que consomem a cota do provedor
O gateway SHALL limitar cada IP a 60 requisições por minuto, somadas, em `/api/weather/current/by-coords`, `/api/weather/geocode` e `/api/weather/geocode/reverse`, com a mesma resposta 429 das demais rotas. OPTIONS SHALL NÃO consumir esse limite.

#### Scenario: Autocomplete normal
- **WHEN** o usuário digita o nome de uma cidade com debounce de 350 ms
- **THEN** as buscas são atendidas sem 429

#### Scenario: Script de geocoding
- **WHEN** um IP faz a 61ª chamada a `/api/weather/geocode` dentro de um minuto
- **THEN** a resposta é HTTP 429 com `retryAfter`

### Requirement: 429 do provedor não bloqueia o visitante
O frontend SHALL identificar o 429 do rate limit do gateway pelo campo `retryAfterMs` no corpo. Um 429 sem esse campo, repassado do provedor externo, SHALL ser tratado como falha temporária comum, sem evento `rate-limit` e sem bloqueio.

#### Scenario: Cota do provedor esgotada
- **WHEN** a weather-api repassa um 429 da OpenWeather ("Limite da API externa atingido") sem `retryAfterMs`
- **THEN** a consulta falha com erro temporário exibido na tela, sem modal e sem bloqueio de 1 h

## MODIFIED Requirements

### Requirement: Bloqueio no frontend
Ao receber 429 do rate limit do gateway (ou 500 cuja mensagem contenha "Muitas requisições"), o frontend SHALL emitir o evento `rate-limit`, rejeitar a consulta com `RateLimitError` sem novas tentativas, e bloquear o uso por 1 hora, persistindo o fim do bloqueio em `localStorage['rl-blocked-until']`. Um bloqueio ativo SHALL NÃO ser estendido por novos 429, SHALL sobreviver a recarregamento da página e SHALL expirar sozinho, exibindo contagem regressiva.

#### Scenario: Primeiro 429
- **WHEN** o gateway responde 429 a uma consulta de clima
- **THEN** o modal de limite aparece com contagem regressiva de 1 h e as consultas não são repetidas

#### Scenario: Recarregar durante o bloqueio
- **WHEN** o usuário recarrega a página com bloqueio ainda válido
- **THEN** o bloqueio é restaurado com o tempo restante

#### Scenario: Bloqueio vencido
- **WHEN** o horário salvo já passou
- **THEN** a chave é removida e o uso é liberado
