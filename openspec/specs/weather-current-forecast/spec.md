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

### Requirement: Atualização forçada
`POST /api/v1/weather/refresh` com corpo `{ "city": "..." }` SHALL buscar o clima atual da cidade, persistir e devolver a leitura, com as mesmas regras de validação de `current`. Pelo gateway (`POST /api/weather/refresh`) a rota SHALL exigir token de administrador.

#### Scenario: Refresh de cidade válida
- **WHEN** o administrador envia `POST /api/weather/refresh` com `{ "city": "Curitiba" }`
- **THEN** a resposta é HTTP 200 com o clima atual de Curitiba e a leitura é persistida

#### Scenario: Refresh anônimo
- **WHEN** um cliente sem token envia `POST /api/weather/refresh`
- **THEN** a resposta é HTTP 401 e a OpenWeather não é consultada

### Requirement: Clima atual por coordenadas
A weather-api SHALL responder `GET /api/v1/weather/current/by-coords?lat=&lon=` com o clima atual da OpenWeather no mesmo formato de `current`, com `lat` entre -90 e 90 e `lon` entre -180 e 180. A leitura SHALL NÃO ser persistida e SHALL ser reutilizada por 10 minutos para as mesmas coordenadas arredondadas a 2 casas decimais.

#### Scenario: Marcador no mapa
- **WHEN** o frontend pede `current/by-coords?lat=-23.55&lon=-46.63`
- **THEN** a resposta é HTTP 200 com o clima atual daquele ponto e nada é gravado em `weather_db`

#### Scenario: Ponto sem nome de cidade
- **WHEN** o provedor devolve o clima de um ponto no oceano com nome vazio
- **THEN** a resposta é HTTP 200 com `city` vazio e nenhum registro é criado

#### Scenario: Cliques próximos
- **WHEN** dois cliques caem em `-23.551,-46.633` e `-23.554,-46.629` em menos de 10 minutos
- **THEN** o segundo é atendido pelo cache, sem nova chamada ao provedor

#### Scenario: Longitude inválida
- **WHEN** o frontend envia `lon=200`
- **THEN** a resposta é HTTP 400 de validação

### Requirement: Validação da API key no startup
A weather-api SHALL validar a presença de `OPENWEATHER_API_KEY` no startup e SHALL falhar a inicialização (fail-fast) com mensagem clara se a chave estiver ausente ou vazia, em vez de subir e degradar silenciosamente a cada request.

#### Scenario: Startup sem API key
- **WHEN** o serviço é iniciado sem `OPENWEATHER_API_KEY` (ausente ou vazia)
- **THEN** a inicialização falha com uma mensagem indicando que a chave é obrigatória
- **AND** o container não entra em estado `healthy` servindo requests que falhariam com 401

#### Scenario: Startup com API key presente
- **WHEN** o serviço é iniciado com `OPENWEATHER_API_KEY` preenchida
- **THEN** a inicialização conclui normalmente

### Requirement: URL base do provedor configurável
A weather-api SHALL aceitar `OPENWEATHER_BASE_URL` para definir a URL base da OpenWeather, com o mesmo valor padrão de hoje (`https://api.openweathermap.org/data/2.5`) quando ausente. O geocoding SHALL derivar da origem dessa URL. A chave continua obrigatória e o log SHALL continuar mascarando `appid=`.

#### Scenario: Sem a variável
- **WHEN** a weather-api sobe sem `OPENWEATHER_BASE_URL`
- **THEN** o clima e o geocoding usam `https://api.openweathermap.org`

#### Scenario: Apontando para um stub
- **WHEN** `OPENWEATHER_BASE_URL=http://wiremock:8080/data/2.5` e a chave é `ci-fake-key`
- **THEN** `current` e `geocode` chamam `http://wiremock:8080/data/2.5/weather` e `http://wiremock:8080/geo/1.0/direct`

#### Scenario: Chave ausente com URL customizada
- **WHEN** a chave está vazia e a URL base é customizada
- **THEN** a inicialização falha com a mesma mensagem de chave obrigatória
