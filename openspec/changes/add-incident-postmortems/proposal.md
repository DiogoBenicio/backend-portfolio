## Why

O repositório corrigiu incidentes reais sem deixar registro do que aconteceu, por que aconteceu e o que mudou para não repetir: o gateway devolveu 500 no lugar de 429 e a chave da OpenWeather ficou exposta no browser por meses. A informação existe só espalhada em commits e changes arquivadas. Quem avalia o portfólio, e o próprio dono daqui a seis meses, não consegue ver o aprendizado; post-mortems blameless são um sinal direto de maturidade de engenharia.

## What Changes

- Pasta `docs/postmortems/` com o template blameless (resumo, impacto, linha do tempo, causa raiz, o que funcionou, ações com dono e status) e o índice `README.md`.
- Dois post-mortems reconstruídos do histórico git e das changes arquivadas:
  - PM-001: o gateway devolvia 500 em vez de 429 quando o rate limit estourava (correção `b6d1a99`);
  - PM-002: a chave da OpenWeather exposta no bundle e nas requisições do browser (changes `move-openweather-key-to-backend` e `redact-openweather-key-in-logs`).
- Link para o índice no `README.md` principal.
- Script `scripts/docs/check-postmortems.sh`, executado no CI, que valida a estrutura de cada post-mortem e a presença no índice.
- Nova capability `engineering-docs` com os requisitos do processo (post-mortem obrigatório, template, índice, ações rastreáveis).

### Fora de escopo

- Ferramenta de incidentes, on-call, severidades formais ou SLO.
- Post-mortems de problemas que nunca chegaram à produção (bugs achados em revisão).
- Reescrever o histórico git ou as changes arquivadas.
- Serviços afetados: nenhum em tempo de execução (nginx, frontend, gateway-api, nps-api, weather-api, postgres e infra não mudam); só documentação, um script e o CI.

## Capabilities

### New Capabilities
- `engineering-docs`: documentação de engenharia do repositório que precisa permanecer verdadeira e rastreável, começando pelos post-mortems de incidentes de produção.

### Modified Capabilities

## Impact

- Novos: `docs/postmortems/README.md`, `docs/postmortems/TEMPLATE.md`, `docs/postmortems/PM-001-gateway-500-no-lugar-de-429.md`, `docs/postmortems/PM-002-chave-openweather-exposta.md`, `scripts/docs/check-postmortems.sh`.
- Alterados: `README.md` (link), `.github/workflows/ci.yml` (passo do script, depende da change `add-ci-cd-pipeline`), skill `release-versioning` (item de checklist).
- Coordenação: a change `improve-readme-presentation` também cria `engineering-docs`; os requisitos aqui e lá têm nomes diferentes e são todos ADDED, então a ordem de arquivamento não importa.
- Custo e memória na VM: nenhum.
