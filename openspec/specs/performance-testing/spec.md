# performance-testing Specification

## Purpose

Mede latência e taxa de erro da stack com k6 e prova que o rate limit do gateway se comporta como especificado, com cenários reproduzíveis localmente e no CI (sob demanda) e resultados publicados em `docs/performance.md`, sem nunca gerar carga contra produção por engano.

## Requirements

### Requirement: Testes de carga reproduzíveis
O repositório SHALL ter scripts k6 em `loadtest/` com os cenários `smoke`, `load` e `rate-limit`, executáveis localmente por `loadtest/run.sh` contra a stack do Docker Compose com os mesmos `mem_limit` de produção.

#### Scenario: Execução local
- **WHEN** o desenvolvedor sobe a stack com o override de teste e roda `loadtest/run.sh load`
- **THEN** o k6 executa o cenário e termina com código diferente de zero se um threshold for violado

### Requirement: Provedor externo isolado nos testes
Os testes de carga SHALL apontar a weather-api para um stub do provedor de clima por configuração de ambiente, sem consumir a cota da OpenWeather e sem exigir a chave real.

#### Scenario: Teste sem chave da OpenWeather
- **WHEN** o `load-test` roda no CI sem o segredo da OpenWeather
- **THEN** a weather-api responde a partir do stub e nenhuma requisição chega a `api.openweathermap.org`

### Requirement: Prova do rate limit sob carga
O cenário `rate-limit` SHALL comprovar que o gateway responde 429 com os cabeçalhos do contrato após 500 requisições por minuto no total e após 60 por minuto nas rotas de cota da OpenWeather.

#### Scenario: Limite global
- **WHEN** um IP faz 501 requisições em um minuto a uma rota leve
- **THEN** a 501ª recebe HTTP 429 com `retry-after`

#### Scenario: Limite das rotas de cota
- **WHEN** o mesmo IP faz 61 requisições em um minuto a `/api/weather/geocode`
- **THEN** a 61ª recebe HTTP 429 com `retryAfterMs` no corpo

### Requirement: Limiares de desempenho no CI
O job `load-test` do CI, disparado só por `workflow_dispatch`, SHALL falhar quando o p95 da leitura em cache passar de 300 ms ou a taxa de erro, excluídos os 429 esperados, passar de 1%.

#### Scenario: Regressão de latência
- **WHEN** uma mudança faz o p95 da leitura em cache subir para 450 ms
- **THEN** o job `load-test` termina com falha e o resumo fica disponível como artefato

### Requirement: Produção protegida
Os cenários `load` e `rate-limit` SHALL recusar alvo remoto. O `smoke` contra produção SHALL exigir alvo e flag explícitos e usar no máximo 1 requisição por segundo.

#### Scenario: Carga apontada para produção
- **WHEN** alguém roda `loadtest/run.sh load --target https://exemplo.com`
- **THEN** o script recusa a execução sem enviar nenhuma requisição

### Requirement: Resultados publicados
Os resultados SHALL ser registrados em `docs/performance.md` com data, versão, commit e hardware, e os números-chave SHALL constar no README.

#### Scenario: Nova release
- **WHEN** uma release altera o desempenho
- **THEN** `docs/performance.md` ganha uma linha com data, versão, hardware e percentis da nova medição
