# Design

## Context

Ver `proposal.md` — Why. Estado atual relevante (confirmado no código):

- **Frontend**: `src/app/providers.tsx:18` usa `throwOnError: (error) => !isRateLimitError(error)` — ou seja, **qualquer** erro que não seja rate-limit é relançado e, sem nenhum `error.tsx`, derruba a árvore React. `weatherClient.ts:14` tem `timeout: 10000` (10 s); `npsClient.ts:7` tem 8 s.
- **weather-api**: o gap-fill (`GetWeatherSensorsService:107`) chama `repository.save(point)` por ponto. O adapter (`PostgresWeatherAdapter:83-93`) já tenta ser idempotente com `if (!existsById) save` dentro de `@Transactional` + `catch (DataIntegrityViolationException)`, mas isso **não** é seguro: ao violar a PK, o Spring marca a transação como rollback-only e lança `UnexpectedRollbackException` no commit, que escapa do `catch`. Daí o HTTP 500 `weather_data_pkey` visto em produção.
- **Cadeia de timeouts** (atual): axios 10 s → nginx `/api` `proxy_read_timeout 30s` → gateway `ProxyService.ts:49` `timeout: 15000` → weather `UseCaseConfig.java:32` `responseTimeout(15s)`. O `/sensors` com gap-fill faz 2 chamadas externas em série (OpenWeather + Open-Meteo), podendo passar de 10 s e estourar o axios antes de qualquer resposta.
- **wind-field**: `GetWindFieldService` usa campos `volatile` com check-then-fetch, sem exclusão mútua.

## Goals / Non-Goals

**Goals**: o painel nunca mostra "Application error"; falhas viram estado de erro tratado em pt-BR; o `/sensors` deixa de dar 500 por chave duplicada; falhas de provedor são previsíveis (502/504) e limitadas no tempo; cache de wind-field sem busca duplicada.

**Non-Goals**: redesenho visual do painel; tornar o gap-fill assíncrono/filas (fica como melhoria futura); mover a OpenWeather key (outra change); hardening de config (health/ddl-auto/CSP/CORS — outra change).

## Decisions

### D1 — Frontend: não lançar erros de query; tratar na UI
Trocar `throwOnError` para `false` (todas as queries) no `QueryClient`. Cada hook/consulta passa a expor `isError`/`error`/`isLoading`, e os componentes renderizam um bloco de erro em pt-BR com "tentar novamente" (`refetch`). Mantém-se o tratamento de `RateLimitError` (mensagem de limite). **Alternativa descartada**: manter `throwOnError` e depender só de Error Boundary — perde granularidade (um erro derruba a página toda em vez do bloco).

### D2 — Error Boundary de rota como rede de segurança
Criar `src/app/error.tsx` (boundary global do App Router) e, se necessário, `src/app/dashboard/error.tsx`, com UI amigável em pt-BR e botão `reset()`. Captura exceções de renderização remanescentes. Complementa D1, não o substitui.

### D3 — Gap-fill idempotente via upsert atômico
Substituir o check-then-save por um `INSERT ... ON CONFLICT (id) DO NOTHING` nativo no adapter (novo método no `WeatherJpaRepository` com `@Modifying @Query(nativeQuery=true)`, ou `saveSlotIfAbsent`). É atômico, livre de race e não gera `UnexpectedRollbackException`. O método `save(Weather)` do port passa a delegar ao upsert. **Alternativa descartada**: manter catch dentro de `@Transactional` — não resolve o rollback-only.

**Nota de implementação**: o SQL ficou `ON CONFLICT DO NOTHING` **sem** o alvo `(id)`, porque o H2 2.2 usado nos testes não aceita o alvo nem em modo PostgreSQL. No PostgreSQL é equivalente enquanto `weather_data` tiver só a PK como constraint única. Se uma nova constraint única for criada, reavaliar (o `DO NOTHING` sem alvo também engoliria conflitos nela).

### D4 — Timeouts externos explícitos + 502 para resposta vazia/inválida
Adicionar `.timeout(Duration.ofSeconds(6))` ao `Mono` antes de **todo** `.block()`/`.blockOptional()` nos adapters OpenWeather e Open-Meteo (garante corte mesmo com streaming lento, independente do `responseTimeout` do HttpClient). No campo de vento, o timeout é aplicado por cidade e a cidade que estoura é descartada (degrada para resultado parcial). Resposta vazia/inválida do provedor é sinalizada por uma exceção dedicada dos adapters (`ProviderResponseException`) e mapeada para **502** no `GlobalExceptionHandler`; uma `IllegalStateException` genérica continua caindo no 500 (não mascara bug interno como falha de terceiro). Timeout de provedor continua **504**.

**Revisão (pós-implementação):** o valor passou de 8 s para 6 s. Com 8 s, o pior caso do gap-fill do `/sensors` (OpenWeather para obter coordenadas + Open-Meteo, em série) somava ~16 s e estourava os 15 s do gateway, que devolvia 504 antes de a weather-api responder `200 partial=true`. Com 6 s: 6 + 6 = 12 s < 15 s. Decisão do usuário: reduzir os internos em vez de subir o timeout do gateway.

### D5 — Alinhamento da cadeia de timeouts
Regra: cada camada externa espera mais que a interna, e o cliente tem orçamento suficiente para o endpoint pesado.
- weather `WebClient`: 6 s por chamada externa (D4; gap-fill no pior caso 6 + 6 = 12 s).
- gateway `ProxyService`: mantém 15 s.
- nginx `/api`: mantém 30 s.
- axios: manter 10 s para endpoints leves (current/forecast) e usar **timeout maior (30 s) só para as chamadas pesadas** (`/sensors`, `/history`) que podem fazer gap-fill, via `config` por-requisição. Assim o usuário espera o gap-fill em vez de receber timeout; e, se ainda falhar, D1 mostra erro tratado.

### D6 — Cache de wind-field seguro para concorrência
Proteger o trecho check-then-fetch do `GetWindFieldService` com `synchronized` (ou `AtomicReference<Cached>` com dupla verificação). Como a busca leva segundos, usar lock simples no método é aceitável para a carga de 1 VM. **Alternativa**: `Caffeine` com `get(key, loader)` — adiciona dependência; descartada por enquanto.

### D7 — Fail-fast da API key no startup
Validar `OPENWEATHER_API_KEY` na inicialização (`@PostConstruct` nas properties de config, ou `@Validated` + `@NotBlank`), falhando o boot com mensagem clara se ausente/vazia.

## Risks / Trade-offs

- **[axios 30 s em `/sensors` deixa o usuário esperando mais]** → aceitável: há spinner (D1) e é melhor que crash; o upsert (D3) remove o 500 que era a falha mais comum, então o caminho feliz responde rápido.
- **[upsert nativo acopla ao dialeto PostgreSQL (`ON CONFLICT`)]** → aceitável: produção e dev usam PostgreSQL 15; documentar no método.
- **[`synchronized` serializa requisições de wind-field durante a busca]** → aceitável: resposta cacheada por 10 min e baixa concorrência real.
- **[fail-fast pode derrubar o boot em ambiente mal configurado]** → é o comportamento desejado; mensagem clara orienta a correção.

## Migration Plan

Sem migração de dados (schema inalterado). Deploy por serviço: `docker compose up --build -d weather-api` e `nginx`/`gateway-api` se tocados; frontend via rebuild do nginx (static export embutido). Rollback: reverter o commit e reconstruir. Ordem sugerida: weather-api (upsert/502/timeout) → gateway/nginx (timeouts) → frontend (resiliência).

## Open Questions

Nenhuma que altere specs ou tarefas.
