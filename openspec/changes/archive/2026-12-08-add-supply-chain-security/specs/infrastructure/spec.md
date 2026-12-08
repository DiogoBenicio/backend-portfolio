## ADDED Requirements

### Requirement: Atualização automática de dependências
O repositório SHALL ter `.github/dependabot.yml` cobrindo `npm` (gateway-api, nps-api, frontend), `maven` (weather-api), `docker` (Dockerfiles e imagens do compose) e `github-actions`, com frequência semanal e atualizações minor e patch agrupadas num PR por ecossistema. Atualizações major SHALL gerar PR separado.

#### Scenario: Semana com várias atualizações
- **WHEN** há cinco atualizações patch de dependências npm do gateway-api numa semana
- **THEN** o Dependabot abre um único PR agrupado para elas

#### Scenario: Atualização major
- **WHEN** sai uma versão major de uma dependência do frontend
- **THEN** o Dependabot abre um PR próprio, fora do grupo minor e patch

### Requirement: Análise estática com CodeQL
O workflow `codeql.yml` SHALL analisar `javascript-typescript` e `java` em todo pull request para a `main` e uma vez por semana, publicando os achados no code scanning do repositório.

#### Scenario: Vulnerabilidade introduzida em PR
- **WHEN** um pull request adiciona código com injeção detectável pelo CodeQL
- **THEN** o alerta aparece no code scanning e no check do PR

### Requirement: Varredura de imagens no CI
O job `docker-build` do `ci.yml` SHALL escanear com Trivy as imagens de `weather-api`, `nps-api`, `gateway-api` e `nginx` e falhar quando houver vulnerabilidade `CRITICAL` ou `HIGH` com correção disponível. O resultado SHALL ser enviado como SARIF ao code scanning.

#### Scenario: Imagem base com CVE corrigível
- **WHEN** a imagem base de uma API tem uma CVE `HIGH` com versão corrigida disponível
- **THEN** o job daquela imagem falha e o achado aparece no code scanning

#### Scenario: CVE sem correção
- **WHEN** uma CVE `CRITICAL` não tem versão corrigida
- **THEN** o job não falha por ela

### Requirement: Exceções de vulnerabilidade justificadas
Toda entrada do `.trivyignore` SHALL ter motivo e data de revisão no comentário anterior, e o CI SHALL falhar se faltar um dos dois ou se a data estiver vencida.

#### Scenario: Entrada sem justificativa
- **WHEN** um commit adiciona um CVE ao `.trivyignore` sem comentário de motivo
- **THEN** o CI falha apontando a linha

#### Scenario: Revisão vencida
- **WHEN** a data de revisão de uma entrada já passou
- **THEN** o CI falha pedindo reavaliação

### Requirement: Actions fixadas por SHA
Toda action usada em `.github/workflows/` SHALL ser referenciada pelo SHA completo do commit, com a tag num comentário na mesma linha, e o Dependabot SHALL manter esses SHAs atualizados.

#### Scenario: Action por tag mutável
- **WHEN** um workflow referencia `actions/checkout@v4`
- **THEN** a revisão do PR rejeita a mudança, pedindo o SHA com a tag em comentário
