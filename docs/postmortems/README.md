# Post-mortems

Registro blameless dos incidentes de produção do portfólio: o que aconteceu, por que aconteceu e o que mudou para não repetir. A regra é a capability `engineering-docs` do OpenSpec.

## Quando escrever

- **Incidente** é comportamento errado visível a visitantes em produção ou exposição de segredo. Bug achado em revisão e corrigido antes do deploy não exige post-mortem.
- **Prazo:** até 7 dias corridos depois de a correção ser publicada na `main`.
- **Formato:** copie o [template](./TEMPLATE.md) para `PM-NNN-titulo-curto.md` e acrescente uma linha no índice abaixo.
- **Fatos:** cada linha da linha do tempo cita commit, tag ou change. O que não foi medido fica escrito como "não medido", sem estimativa.
- **Ações:** cada uma tem ID, dono e status `feito` ou `aberto`; ação `feito` cita a evidência. A coluna "Ações abertas" do índice acompanha as tabelas dos documentos.

A estrutura e o índice são validados por `scripts/docs/check-postmortems.sh`.

## Índice

| ID | Título | Data do incidente | Serviço afetado | Ações abertas |
|---|---|---|---|---|
| [PM-001](./PM-001-gateway-500-no-lugar-de-429.md) | Gateway devolvia 500 no lugar de 429 quando o rate limit estourava | 2026-05-29 a 2026-12-04 | gateway-api, frontend | 2 |
| [PM-002](./PM-002-chave-openweather-exposta.md) | Chave da OpenWeather exposta no browser e nos logs da weather-api | 2026-05-21 a 2026-12-04 | frontend, nginx, weather-api | 2 |
| [PM-003](./PM-003-apis-fora-apos-deploy-cancelado.md) | APIs fora do ar por 13 h depois do deploy da v1.4.0 cancelado no meio | 2026-12-08 a 2026-12-09 | gateway-api, weather-api | 3 |
