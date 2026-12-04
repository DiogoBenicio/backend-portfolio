# Spec Delta

## MODIFIED Requirements

### Requirement: Falhas do provedor de clima
Falhas da OpenWeather SHALL ser traduzidas em: 401 (API key inválida ou ausente), 404 (cidade não encontrada), 429 (limite do provedor atingido), 502 (outro erro do provedor, incluindo resposta vazia ou inválida) e 504 (provedor inacessível), sempre com mensagem em pt-BR e sem detalhes internos. Toda chamada ao provedor externo SHALL ter um timeout explícito de modo que um provedor lento resulte em 504 dentro do orçamento de tempo do request, sem segurar o thread indefinidamente.

#### Scenario: Provedor fora do ar
- **WHEN** a conexão com a OpenWeather falha
- **THEN** a resposta é HTTP 504 com mensagem "Não foi possível alcançar o provedor de clima. Tente novamente em instantes."

#### Scenario: Resposta vazia ou inválida do provedor
- **WHEN** a OpenWeather responde com corpo vazio ou em formato inválido
- **THEN** a resposta é HTTP 502 com mensagem em pt-BR, não HTTP 500

#### Scenario: Provedor lento além do orçamento
- **WHEN** a OpenWeather aceita a conexão mas não responde dentro do timeout configurado
- **THEN** a chamada é abortada e a resposta é HTTP 504 em pt-BR, sem bloquear o thread além do timeout

## ADDED Requirements

### Requirement: Validação da API key no startup
A weather-api SHALL validar a presença de `OPENWEATHER_API_KEY` no startup e SHALL falhar a inicialização (fail-fast) com mensagem clara se a chave estiver ausente ou vazia, em vez de subir e degradar silenciosamente a cada request.

#### Scenario: Startup sem API key
- **WHEN** o serviço é iniciado sem `OPENWEATHER_API_KEY` (ausente ou vazia)
- **THEN** a inicialização falha com uma mensagem indicando que a chave é obrigatória
- **AND** o container não entra em estado `healthy` servindo requests que falhariam com 401

#### Scenario: Startup com API key presente
- **WHEN** o serviço é iniciado com `OPENWEATHER_API_KEY` preenchida
- **THEN** a inicialização conclui normalmente
