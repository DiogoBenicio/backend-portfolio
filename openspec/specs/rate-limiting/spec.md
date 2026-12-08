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

### Requirement: Limite estrito de login
O gateway SHALL limitar `POST /api/auth/login` a 5 requisições por minuto por IP, com o contrato 429 padrão, e SHALL limitar `/api/auth/refresh` e `/api/auth/logout` a 30 por minuto por IP. OPTIONS SHALL NÃO consumir esses limites.

#### Scenario: Força bruta
- **WHEN** um IP faz a 6ª tentativa de login dentro de um minuto
- **THEN** a resposta é HTTP 429 com `retryAfter` e nenhuma senha é verificada
