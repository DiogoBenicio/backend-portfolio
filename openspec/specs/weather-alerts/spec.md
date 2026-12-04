# weather-alerts Specification

## Purpose
Exibir os avisos meteorológicos oficiais do INMET no dashboard, obtidos e normalizados pelo gateway a partir do RSS público, sem que uma falha do INMET quebre a tela.

## Requirements

### Requirement: Avisos normalizados do INMET
`GET /api/inmet-alerts` no gateway SHALL buscar o RSS `https://apiprevmet3.inmet.gov.br/avisos/rss` (timeout 8 s) e devolver uma lista de avisos `{ id, event, severity, start, end, description, areas[] }`, com entidades HTML decodificadas e `severity` em `perigo`, `perigo_potencial` ou `atencao`. A resposta de sucesso SHALL ter `Cache-Control: s-maxage=1800, stale-while-revalidate`.

#### Scenario: RSS com avisos
- **WHEN** o INMET devolve itens com severidade "Perigo Potencial"
- **THEN** cada aviso sai com `severity = "perigo_potencial"` e a lista de áreas separada por vírgula

#### Scenario: Item sem identificador
- **WHEN** um item do RSS não tem `guid`
- **THEN** esse item é descartado

### Requirement: Degradação silenciosa
Qualquer falha do INMET (status não 2xx, timeout, erro de rede) SHALL resultar em HTTP 200 com lista vazia e registro de aviso no log.

#### Scenario: INMET fora do ar
- **WHEN** o RSS demora mais de 8 s
- **THEN** a resposta é HTTP 200 com `[]`

### Requirement: Atualização no frontend
O frontend SHALL reconsultar os avisos a cada 30 minutos e SHALL parar o polling enquanto a consulta estiver em erro.

#### Scenario: Dashboard aberto
- **WHEN** o usuário mantém o dashboard aberto por uma hora
- **THEN** os avisos são reconsultados duas vezes
