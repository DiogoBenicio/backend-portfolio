# test-quality Specification

## Purpose

Garantir que persistência e contratos HTTP sejam verificados contra o ambiente real (PostgreSQL 15 e clientes do frontend), e não apenas contra dobras, com execução obrigatória no CI.

## Requirements

### Requirement: Persistência testada em PostgreSQL real
Os adapters de persistência da weather-api e da nps-api SHALL ser cobertos por testes de integração contra um PostgreSQL 15 real iniciado por Testcontainers, separados dos testes unitários e sem H2. A nps-api SHALL aplicar `prisma migrate deploy` antes dos testes.

#### Scenario: Instante fora de UTC na weather-api
- **WHEN** o teste de integração grava uma leitura de `2025-08-01T15:00:00Z` com a JVM em `America/Sao_Paulo`
- **THEN** a consulta devolve o instante `2025-08-01T15:00:00Z` e o mesmo id determinístico

#### Scenario: Migration aplicada na nps-api
- **WHEN** o teste de integração da nps-api sobe um banco vazio e executa `prisma migrate deploy`
- **THEN** criar, listar com paginação, resumir e excluir respostas funciona pelo `PrismaNpsResponseRepository` real

#### Scenario: Unitários sem Docker
- **WHEN** um desenvolvedor roda `mvn test` ou `npm test` sem Docker disponível
- **THEN** apenas os testes unitários executam e nenhum deles falha por falta de container

### Requirement: Contrato consumer-driven entre frontend e APIs
Os clientes `weatherClient` e `npsClient` do frontend SHALL gerar pacts Pact, versionados em `contracts/pacts/` e sem broker, escritos nos paths públicos `/api/weather/*` e `/api/nps/*`. A weather-api e a nps-api SHALL verificar esses pacts com a reescrita de path do gateway aplicada.

#### Scenario: Provedor quebra o contrato
- **WHEN** a weather-api remove o campo `temperature` da resposta de `/api/v1/weather/current`
- **THEN** a verificação do pact `frontend-weather-api` falha apontando a interação `current`

#### Scenario: Cliente do frontend muda a chamada
- **WHEN** o `npsClient` passa a chamar `/summary?pagina=` em vez de `/summary?page=`
- **THEN** o teste do consumidor regenera o pact e a verificação da nps-api falha se o provedor não aceitar a nova query

### Requirement: Reescrita do gateway coerente com os pacts
Todo path de requisição registrado nos pacts SHALL resolver, pelo `PATH_REWRITES` real do gateway, para o upstream e o prefixo interno que os provedores verificam. Um path sem regra de reescrita SHALL falhar o teste do gateway.

#### Scenario: Regra do gateway alterada
- **WHEN** alguém muda `/api/v1/nps/` para `/api/v2/nps/` em `routeConfig.ts` sem atualizar o provedor
- **THEN** o teste `pactRouting` do gateway falha indicando o path do pact afetado

### Requirement: Testes de integração e de contrato obrigatórios no CI
O workflow `CI` SHALL executar os testes de integração da weather-api e da nps-api e o ciclo de contrato (consumidor, depois provedores) em todo push e pull request. Um pact desatualizado em relação ao consumidor SHALL falhar o run.

#### Scenario: Pact não commitado
- **WHEN** um pull request altera o `weatherClient` e não commita o pact regenerado
- **THEN** o job `contract` falha porque `git diff --exit-code contracts/pacts` encontra mudança

#### Scenario: Integração quebrada bloqueia o deploy
- **WHEN** um teste `*IT` da weather-api falha num pull request
- **THEN** o run do `CI` termina com falha e o job de deploy não executa
