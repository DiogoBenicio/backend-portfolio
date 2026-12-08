## 1. Stub do provedor (agente: deploy)

- [x] 1.1 (reaproveitou `e2e/wiremock/mappings` da add-e2e-tests, sem duplicar; o atraso de 50 ms vem de `POST /__admin/settings` no `setup` do k6, não de mapping) Criar `loadtest/wiremock/` com mapeamentos para `/data/2.5/weather`, `/forecast`, `/geo/1.0/direct` e `/geo/1.0/reverse` (JSON baseado em respostas reais anonimizadas, atraso de 50 ms); verificar com `curl` no stub devolvendo os campos exigidos pelos DTOs de `adapter/out/openweather/dto`
- [x] 1.1a (já feito pela add-e2e-tests; nada a alterar) (backend) Se a `add-e2e-tests` ainda não tornou a URL configurável: trocar `openweather.base-url` por `${OPENWEATHER_BASE_URL:https://api.openweathermap.org/data/2.5}` em `weather-api/src/main/resources/application.yml`; verificar com a weather-api subindo com a variável apontando para o stub e `mvn test` verde
- [x] 1.2 Criar `loadtest/docker-compose.loadtest.yml` com `openweather-stub` (imagem `wiremock/wiremock` fixada, `mem_limit: 256m`), `OPENWEATHER_BASE_URL` e chave fictícia na weather-api, e `k6` no profile `loadtest` (`mem_limit: 256m`); verificar com `docker compose -f docker-compose.yml -f loadtest/docker-compose.loadtest.yml config` mostrando os `mem_limit` de produção inalterados
- [x] 1.3 Subir a stack com o override (`docker compose ... up --build -d`) e confirmar que `/api/weather/current?city=...` responde pelo stub sem tráfego externo; verificar com os logs do stub e `docker compose exec weather-api` sem conexões a `api.openweathermap.org`

## 2. Scripts k6 (agente: test-engineer)

- [x] 2.1 (resolvido: `/current?city=` sempre consulta o provedor e grava no banco; o cache é `/current/by-coords` (TtlCache 10 min, cota 60/min), usado a 0,5 req/s, e `cities`/`nps summary` são leituras no banco) Resolver a questão em aberto do design: identificar qual endpoint de clima é atendido por cache (`TtlCache`/leitura do banco) e fixar o cenário `load` nele; verificar com duas chamadas consecutivas e métricas do stub (a segunda não chega ao stub)
- [x] 2.2 Escrever `loadtest/smoke.js` (health do gateway, clima, NPS summary, 1 VU); verificar com `loadtest/run.sh smoke` passando na stack local
- [x] 2.3 Escrever `loadtest/load.js` com `constant-arrival-rate` (4 req/s clima e 3 req/s NPS), tags `kind:cached_read` e thresholds p95 < 300 ms, erro < 1%, checks > 99%; verificar com `loadtest/run.sh load` passando e com um threshold forçado a falhar (p95 < 1 ms) saindo com código diferente de zero
- [x] 2.4 Escrever `loadtest/rate-limit.js` (501 chamadas a `/api/weather/cities`, 61 a `/api/weather/geocode`, verificação do contrato do 429, tag `expected_429`); verificar com `loadtest/run.sh rate-limit` após 70 s de espera, e com o `load` seguinte passando
- [x] 2.5 Escrever `loadtest/run.sh` com a recusa de alvo remoto para `load` e `rate-limit`, e `smoke` remoto só com `--target` e `--i-know-this-is-production` a no máximo 1 req/s; verificar com testes em shell (alvo remoto recusado sem requisição, flag ausente recusada)

## 3. CI (agente: deploy)

- [ ] 3.1 Adicionar o job `load-test` ao `ci.yml` (só `workflow_dispatch`, sem acesso ao environment `production`, sobe a stack com o override, espera os healthchecks, roda os três cenários com 70 s entre `load` e `rate-limit`, sobe o resumo JSON como artefato e derruba a stack com `down` sem `-v` do projeto de teste); verificar com `actionlint` e um disparo manual verde — **implementado; a verificação no GitHub Actions fica para o primeiro push**
- [ ] 3.2 Rodar o job com um threshold propositalmente violado numa branch descartável; verificar o job vermelho e o artefato disponível — **implementado; a verificação no GitHub Actions fica para o primeiro push**

## 4. Resultados e documentação (agente: deploy)

- [x] 4.1 Criar `docs/performance.md` (metodologia, comando de reprodução, tabela com data, versão, commit e hardware, avisos sobre o runner) e preencher com a primeira medição; verificar com os números batendo com o resumo JSON do run
- [x] 4.2 Adicionar os números-chave ao README com link para o documento; verificar com `openspec validate add-load-testing --strict` e `openspec validate --all --strict`

## 5. Registro (operador)

- [ ] 5.1 (Opcional) Rodar `loadtest/run.sh smoke --target https://<domínio> --i-know-this-is-production` uma vez e anotar o resultado em `docs/performance.md`; verificar com a taxa de 1 req/s e a VM sem alarme de CPU ou memória no e-mail

## Pendências no arquivamento (2026-12-08)

As tarefas ainda abertas acima dependem do dono ou de um run real do GitHub Actions e foram consolidadas em [`docs/runbooks/pendencias-operador.md`](../../../../docs/runbooks/pendencias-operador.md).
