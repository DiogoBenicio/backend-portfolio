# error-contract Specification

## Purpose
Garantir que todos os serviços respondam erros num formato único, com mensagens em pt-BR e sem vazar detalhes internos (stack, SQL, HTML de upstream, segredos).

## Requirements

### Requirement: Envelope de erro
Toda resposta de erro do gateway, da nps-api e da weather-api SHALL ter o corpo `{ status, error, message }` (na weather-api via `ErrorResponse`), com `message` em pt-BR. Respostas de erro SHALL NÃO conter stack trace, SQL, mensagem crua do Prisma/Hibernate, HTML de upstream ou segredos.

#### Scenario: Exceção não tratada na weather-api
- **WHEN** um erro inesperado ocorre num endpoint
- **THEN** a resposta é HTTP 500 com `message = "Erro interno inesperado"` e o detalhe fica só no log

#### Scenario: Erro 5xx no gateway
- **WHEN** o próprio gateway lança um erro interno
- **THEN** a resposta é HTTP 500 com `message = "Erro interno do servidor"`

### Requirement: Status de validação por serviço
Erros de validação SHALL responder 422 no gateway e na nps-api (validação de schema Fastify) e 400 na weather-api (Bean Validation, parâmetro ausente ou argumento inválido).

#### Scenario: Corpo inválido na nps-api
- **WHEN** o corpo de `POST /api/nps/responses` não tem `score`
- **THEN** a resposta é HTTP 422 com `error = "Unprocessable Entity"`

#### Scenario: Parâmetro ausente na weather-api
- **WHEN** `GET /api/weather/sensors` é chamado sem `from`
- **THEN** a resposta é HTTP 400 com "Parâmetro obrigatório ausente: 'from'"

### Requirement: Mapeamento de falhas externas e internas
Falhas SHALL ser mapeadas de forma consistente: recurso inexistente → 404; limite excedido → 429; erro de provedor ou de upstream → 502; upstream indisponível → 503; timeout → 504.

#### Scenario: Limite da OpenWeather
- **WHEN** a OpenWeather responde 429
- **THEN** a weather-api responde 429 com "Limite da API externa atingido. Tente novamente em instantes."

### Requirement: Segredos fora dos logs
Nenhum serviço SHALL gravar em log chaves de API, senhas ou URLs de provedor que contenham credenciais. Na weather-api, toda saída de log SHALL ter o valor de `appid=` mascarado, inclusive em stack traces, e falhas da OpenWeather SHALL ser registradas apenas com status, tipo de erro e endpoint da própria API.

#### Scenario: Provedor responde erro
- **WHEN** a OpenWeather responde 500 a uma consulta de clima atual
- **THEN** o log da weather-api registra o status e o endpoint `/api/v1/weather/current`, sem a URL do provedor e sem a chave

#### Scenario: Provedor inacessível
- **WHEN** a conexão com a OpenWeather é recusada ou expira durante `/geocode`
- **THEN** a resposta é HTTP 504 e o log não contém `appid=` seguido da chave

#### Scenario: Exceção não tratada com a URL na mensagem
- **WHEN** uma exceção inesperada carrega `...?appid=<chave>` na mensagem ou no stack trace
- **THEN** a linha de log mostra `appid=***`

#### Scenario: Falha no gap-fill
- **WHEN** a busca de coordenadas falha durante o gap-fill de `/sensors`
- **THEN** o aviso no log informa a cidade e o tipo da exceção, sem a mensagem original

### Requirement: Erros de autenticação
Falhas de autenticação do gateway SHALL usar o envelope `{ status, error, message }` em pt-BR: 401 `Unauthorized` para credencial ausente, expirada ou incorreta, 403 `Forbidden` para token inválido, 503 `Service Unavailable` para autenticação não configurada. A resposta SHALL NÃO conter o token, o hash da senha, o `JWT_SECRET` nem o motivo técnico da verificação.

#### Scenario: Token inválido
- **WHEN** o token tem assinatura incorreta
- **THEN** a resposta é `{ status: 403, error: "Forbidden", message: "Token inválido" }` sem detalhes da biblioteca de JWT

#### Scenario: Segredos fora dos logs
- **WHEN** o login falha ou um refresh é reutilizado
- **THEN** o log do gateway não contém senha, token, cookie nem hash
