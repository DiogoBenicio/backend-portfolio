# weather-current-forecast Specification

## Purpose
Expor clima atual e previsão de até 5 dias de qualquer cidade a partir da OpenWeather, persistindo cada leitura de clima atual no PostgreSQL com identificador determinístico por cidade e hora, para alimentar histórico e calendário.

## Requirements

### Requirement: Clima atual por cidade
A weather-api SHALL responder `GET /api/v1/weather/current?city=&country=` com o clima atual obtido da OpenWeather (unidades métricas, idioma pt_br) e SHALL persistir a leitura em `weather_db`. O parâmetro `city` SHALL ser obrigatório, não vazio, com no máximo 100 caracteres e casar com `[a-zA-ZÀ-ÿ0-9 ,.'\-]+`, e SHALL ser aplicado `trim()` antes do uso.

#### Scenario: Cidade válida
- **WHEN** o cliente pede `GET /api/weather/current?city=Uberlândia`
- **THEN** a resposta é HTTP 200 com temperatura, sensação térmica, umidade, pressão, vento, descrição e ícone, e a leitura é salva no banco

#### Scenario: Cidade com caracteres proibidos
- **WHEN** o cliente envia `city=<script>`
- **THEN** a resposta é HTTP 400 com `error = "Validation Error"` e nenhuma chamada à OpenWeather é feita

#### Scenario: Cidade inexistente no provedor
- **WHEN** a OpenWeather responde 404 para a cidade
- **THEN** a resposta é HTTP 404 com `error = "City Not Found"` e mensagem em pt-BR

### Requirement: Identificador determinístico de leitura
Toda leitura persistida SHALL ter id `{city-slug}-{YYYY-MM-DD-HH}` em UTC, em que o slug remove acentos, usa minúsculas e troca qualquer caractere fora de `[a-z0-9]` por `-`. Salvar uma leitura cujo id já existe SHALL NÃO criar registro duplicado nem falhar a requisição.

#### Scenario: Duas consultas na mesma hora
- **WHEN** `current?city=São Paulo` é chamado duas vezes às 14h10 e 14h40 UTC
- **THEN** existe um único registro `sao-paulo-<data>-14` e as duas respostas são HTTP 200

### Requirement: Previsão de até 5 dias
A weather-api SHALL responder `GET /api/v1/weather/forecast?city=&days=` com a previsão diária da OpenWeather. `days` SHALL ter default 5 e aceitar somente 1 a 5. A previsão SHALL NÃO ser persistida.

#### Scenario: Dias fora da faixa
- **WHEN** o cliente envia `days=7`
- **THEN** a resposta é HTTP 400 de validação

### Requirement: Falhas do provedor de clima
Falhas da OpenWeather SHALL ser traduzidas em: 401 (API key inválida ou ausente), 404 (cidade não encontrada), 429 (limite do provedor atingido), 502 (outro erro do provedor) e 504 (provedor inacessível), sempre com mensagem em pt-BR e sem detalhes internos.

#### Scenario: Provedor fora do ar
- **WHEN** a conexão com a OpenWeather falha
- **THEN** a resposta é HTTP 504 com mensagem "Não foi possível alcançar o provedor de clima. Tente novamente em instantes."

### Requirement: Atualização forçada
`POST /api/v1/weather/refresh` com corpo `{ "city": "..." }` SHALL buscar o clima atual da cidade, persistir e devolver a leitura, com as mesmas regras de validação de `current`.

#### Scenario: Refresh de cidade válida
- **WHEN** o cliente envia `POST /api/weather/refresh` com `{ "city": "Curitiba" }`
- **THEN** a resposta é HTTP 200 com o clima atual de Curitiba e a leitura é persistida
