## Context

O gateway limita por IP: 500 req/min no total, 300 req/min em `/api/weather/sensors`, `/calendar`, `/populate` e `/api/nps/*`, e 60 req/min somadas em `/api/weather/current/by-coords`, `/geocode` e `/geocode/reverse` (spec `rate-limiting`). Os valores são constantes no código, não configuráveis por ambiente. A weather-api lê a URL do provedor de `openweather.base-url` (`OpenWeatherProperties`, padrão `https://api.openweathermap.org/data/2.5`) e deriva a base do geocoding (`/geo/1.0`) da origem dessa URL; a chave `openweather.api-key` é `@NotBlank`. Em produção a VM tem 1 GB e a cota gratuita da OpenWeather é pequena.

## Goals / Non-Goals

**Goals:** números reproduzíveis de latência e erro com a topologia real (nginx → gateway → APIs → Postgres) e os mesmos limites de memória da produção; prova automatizada do rate limit; execução no CI sem segredo da OpenWeather.
**Non-Goals:** carga contra produção; stress até quebrar; alterar o código de produção para facilitar teste.

## Decisions

### D1. k6 como ferramenta
Scripts em JavaScript, thresholds nativos que falham o processo, resumo em JSON, imagem `grafana/k6` com versão fixada. Alternativas descartadas: JMeter (XML pesado, JVM extra) e autocannon (sem thresholds e cenários nativos).

### D2. Stub da OpenWeather com WireMock, via propriedade existente
A URL do provedor hoje é fixa em `application.yml` (`openweather.base-url`, sem placeholder), e pelo relaxed binding do Spring só seria lida de `OPENWEATHER_BASEURL`, não de `OPENWEATHER_BASE_URL`. Esta change reaproveita a tarefa 1.2 da `add-e2e-tests`, que troca o valor por `${OPENWEATHER_BASE_URL:https://api.openweathermap.org/data/2.5}` sem mudar o padrão; se ela ainda não tiver sido aplicada, a tarefa 1.1 daqui faz a mesma alteração. A base do geocoding é derivada da origem dessa URL, então uma variável cobre clima, previsão e geocoding, e o stub recebe http://openweather-stub:8080.

### D3. Limites do gateway tratados como parte do cenário, sem alterá-los
Como o limite é por IP e k6 sai de um único IP, o cenário `load` usa taxa constante abaixo dos limites: cerca de 4 req/s em clima (240/min) e 3 req/s em NPS summary (180/min), somando 420/min, menor que 500/min globais e que 300/min de NPS. O teto de vazão medido é, portanto, o do gateway por IP, o que é o comportamento real para um visitante. O cenário `rate-limit` roda sozinho, com 70 s de espera antes (janela de 1 min limpa), em três blocos: 501 chamadas a uma rota leve (`/api/weather/cities`) esperando 429 na 501ª; 61 chamadas a `/api/weather/geocode` esperando 429 na 61ª; verificação do contrato do 429 (`retry-after`, `retryAfterMs`). Alternativas descartadas: variável de ambiente para elevar os limites em teste (altera código de produção e arrisca vazar para a produção) e várias IPs simuladas por `X-Forwarded-For` (o gateway só confia no primeiro proxy, e isso testaria o spoof, não a carga).

### D4. Mesma topologia e `mem_limit` da produção
`docker compose -f docker-compose.yml -f loadtest/docker-compose.loadtest.yml --profile loadtest up --build -d`. Os `mem_limit` de produção não são sobrescritos (postgres 256 MB, weather-api 420 MB, nps-api 128 MB, gateway-api 96 MB). O runner do GitHub tem mais CPU que a VM (1/8 OCPU), então a latência do CI é otimista; `docs/performance.md` registra o hardware e declara que o número local ou do CI não é o da VM.

### D5. Nunca contra a produção por padrão
`loadtest/run.sh` só aceita alvo remoto com `--target https://...` e `--i-know-this-is-production`, e nesse caso só roda `smoke` (1 req/s por 30 s); `load` e `rate-limit` recusam alvo remoto. O job do CI não tem alvo remoto. Motivos: a VM de 1 GB cairia e o `rate-limit` bloquearia o IP e queimaria cota da OpenWeather.

### D6. Job `workflow_dispatch` no CI, separado do deploy
Job `load-test` com `if: github.event_name == 'workflow_dispatch'`, sem `needs` do deploy e sem acesso ao environment `production`. Sobe a stack, espera os healthchecks, roda `smoke`, `load` e `rate-limit` nessa ordem (com a espera entre os dois últimos), sobe o resumo JSON como artefato e derruba a stack. Thresholds: `http_req_duration{kind:cached_read}` p95 < 300 ms; `http_req_failed` < 1% excluindo os 429 esperados do cenário `rate-limit` (tag `expected_429`); `checks` > 99%. Os limiares são generosos de propósito para não gerar flakiness em runner compartilhado. Alternativa descartada: rodar em todo PR (minutos demais e ruído).

### D7. Capability nova `performance-testing`
`infrastructure` já descreve como a plataforma roda; thresholds, ambiente de teste e resultados publicados são outro assunto, com ciclo de mudança próprio (os limiares evoluem sem mexer na infraestrutura). Por isso spec nova em vez de ADDED em `infrastructure`.

### D8. Resultados em `docs/performance.md`
Tabela por execução com data, versão (do `pom.xml`/`package.json`), commit, hardware (CPU, RAM, onde rodou), cenário, RPS, p50/p95/p99 e taxa de erro, mais o comando para reproduzir. O README ganha 3 a 4 números-chave com link para o documento.

## Impacto na VM

Nada roda na VM: k6 e WireMock existem só no override de teste (local e runner). Total de memória dos containers de produção continua em 900 MB (postgres 256, weather-api 420, nps-api 128, gateway-api 96), cabendo nos 1 GB. Na máquina de teste os serviços extras têm limite próprio: `openweather-stub` 256 MB e `k6` 256 MB, totalizando 1412 MB com os de produção, que cabe com folga num runner de 16 GB e num notebook de desenvolvimento.

## Risks / Trade-offs

- [Latência do runner não representa a VM] → documentar o hardware e usar limiares largos; o número "da VM" só vem de um smoke de baixa taxa, se o dono quiser.
- [Stub diverge do contrato real da OpenWeather] → mapeamentos copiados de respostas reais anonimizadas; um teste de fumaça valida os campos que os DTOs exigem.
- [Flakiness do CI] → job manual, limiares largos e `summary` como artefato para análise.
- [O `rate-limit` consome a janela do IP e afeta o `load` seguinte] → ordem fixa e espera de 70 s.

## Open Questions

- Qual endpoint de clima é realmente atendido por cache (`TtlCache`)? A busca por `GetCurrentWeatherService` não achou uso direto do cache em `/current?city=`; confirmar na implementação se "clima em cache" é `/current` (leitura do banco) ou `/current/by-coords` (TtlCache, mas na cota de 60/min). Se for o segundo, o cenário `load` precisa respeitar 60/min nessa rota.
- Vale publicar o resultado do CI no `docs/performance.md` automaticamente, ou só manualmente após cada release? Proposta: manual, junto do bump de versão.
