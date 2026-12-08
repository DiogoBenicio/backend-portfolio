# Desempenho e rate limit

Medições dos testes de carga k6 (`loadtest/`). **Os números abaixo vêm de um notebook de desenvolvimento, não da VM de produção** (1/8 OCPU, 1 GB): servem para detectar regressão e provar o rate limit, não para prometer latência em produção. A VM real é bem mais lenta; o único número "da VM" viria do smoke remoto opcional (tarefa 5.1 da change), ainda não executado.

## Metodologia

- **Topologia real:** k6 → nginx → gateway-api → weather-api / nps-api → Postgres, com os mesmos `mem_limit` de produção (postgres 256 MB, weather-api 420 MB, nps-api 128 MB, gateway-api 96 MB).
- **Sem OpenWeather:** o override `loadtest/docker-compose.loadtest.yml` aponta a weather-api (`OPENWEATHER_BASE_URL`) para um WireMock com os mesmos mappings do E2E (`e2e/wiremock/mappings`), com atraso fixo de 50 ms aplicado pelo k6 no `setup`. Nenhuma requisição sai para `api.openweathermap.org` e nenhuma cota é gasta. O stub e o k6 só existem na máquina de teste (256 MB cada).
- **Cenário `load` (2 min, taxa constante):** leitura apenas, abaixo dos limites do gateway (que é por IP e o k6 sai de um IP só): `/api/weather/current/by-coords` 0,5 req/s (atendida pelo `TtlCache` de 10 min, tag `cached_read`), `/api/weather/cities` 2,5 req/s e `/api/nps/summary` 3 req/s (leituras no banco, tag `db_read`). Total de 360 req/min contra o limite de 500/min. **O RPS medido (~6/s) é o desenho do cenário, não o teto do sistema**: o teto por visitante é o rate limit do gateway.
- **`/current?city=` fora do `load`:** essa rota sempre consulta o provedor e grava no banco (não há cache), então o cenário a evitaria para não poluir o banco local; o "clima em cache" é o `by-coords`.
- **Cenário `rate-limit`:** espera 70 s (janela do IP limpa), faz 501 chamadas a `/api/weather/cities` (a 501ª deve ser 429), aguarda a janela global expirar, faz 61 chamadas a `/api/weather/geocode` (a 61ª deve ser 429) e confere o contrato do 429 (`retry-after`, `x-ratelimit-limit`, `retryAfterMs`, corpo). Termina esperando a janela de cota expirar.
- **Limiares (falham o k6, exit 99):** p95 `cached_read` < 300 ms; p95 `db_read` < 500 ms; `http_req_failed` < 1%; `checks` > 99%. No `rate-limit`, o 429 é resposta esperada (`expected_429`) e todos os `checks` devem passar.
- **Produção:** `load` e `rate-limit` recusam alvo remoto; `smoke` remoto exige `--target https://...` e `--i-know-this-is-production` e usa 1 req/s por 30 s.

### Reproduzir

```bash
docker compose -f docker-compose.yml -f loadtest/docker-compose.loadtest.yml --profile loadtest \
  up --build -d --wait postgres weather-api nps-api gateway-api nginx openweather-stub
loadtest/run.sh smoke        # a stack responde
loadtest/run.sh load         # 2 min, thresholds
loadtest/run.sh rate-limit   # espera 70 s antes
loadtest/run.sh all          # os três em sequência
# resumos JSON: loadtest/results/ (ignorado pelo git); no CI: job `load-test` (workflow_dispatch)
```

Os limites do gateway são constantes no código (`app.ts`, `proxyRoutes.ts`); o teste os respeita, não os altera. Depois do `rate-limit`, o próprio script espera a janela expirar, então um `load` seguinte começa limpo.

## Resultados

Ambiente das medições: **2026-12-08**, versão **v1.2.0**, commit base `d7f7bae` (mais os arquivos novos de `loadtest/`, ainda não commitados), WSL2 (kernel 6.18.58.1-microsoft-standard-WSL2) sobre Windows, CPU Intel CC150 3,5 GHz com **16 CPUs lógicas** (`nproc` = 16), **13,6 GB de RAM** visíveis ao WSL (`free -m`: 13977 MB), swap 4 GB, outros containers de desenvolvimento rodando ao mesmo tempo. Não é o hardware da VM (OCI E2 Micro, 1/8 OCPU, 1 GB). Uso de memória observado durante o load: weather-api ~300 MB de 420, gateway ~30 de 96, nps-api ~59 de 128, postgres ~50 de 256.

| Data | Versão | Hardware | Cenário | Requisições | RPS | p50 | p95 | p99 | Erros | 429 |
|---|---|---|---|---|---|---|---|---|---|---|
| 2026-12-08 | v1.2.0 | notebook WSL2 (16 CPUs, 13,6 GB) | smoke (1 VU, 5 iterações) | 21 | 16 | 6,0 ms | 66,5 ms | n/d | 0% | 0 |
| 2026-12-08 | v1.2.0 | idem | load, geral (2 min) | 724 | 6,03 | 4,7 ms | 6,5 ms | 7,5 ms | 0% | 0 |
| 2026-12-08 | v1.2.0 | idem | load, `cached_read` (by-coords) | ~60 | 0,5 | 5,2 ms | 6,9 ms | 7,4 ms | 0% | 0 |
| 2026-12-08 | v1.2.0 | idem | load, `db_read` (cities + NPS summary) | ~660 | 5,5 | 4,7 ms | 6,4 ms | 7,4 ms | 0% | 0 |
| 2026-12-08 | v1.2.0 | idem | rate-limit (501 + 61 chamadas) | 565 | 4,6 | n/d | 5,6 ms | n/d | 0% (429 esperado) | 4 (2 por bloco) |

Resultado do `rate-limit`: as 500 primeiras chamadas globais e as 60 primeiras de `geocode` passaram, a 501ª e a 61ª retornaram 429 com `retry-after`, `x-ratelimit-limit` e `retryAfterMs`, e os 15 checks passaram. Em outras duas execuções completas do `load` no mesmo dia, o p95 de `cached_read` ficou em 7,6 ms e 8,1 ms (uma delas com 13 iterações descartadas, 1,8%, por oscilação do WSL).

> O CI (job `load-test`, manual) usa runner compartilhado do GitHub, também mais rápido que a VM; os limiares são largos de propósito. Registre aqui uma nova linha a cada release que mexa em desempenho.
