# Spec Delta

## MODIFIED Requirements

### Requirement: Preenchimento automático de lacunas
Se faltar qualquer hora já passada no intervalo pedido em `/sensors`, o sistema SHALL buscar o histórico horário no Open-Meteo e persistir apenas os slots ausentes que estejam dentro do intervalo e não sejam futuros. A persistência SHALL ser idempotente (reexecução não falha nem duplica, sem erro de chave). Se o gap-fill falhar, o sistema SHALL devolver os dados existentes com `partial = true`, sem erro HTTP.

#### Scenario: Lacuna preenchida
- **WHEN** o banco não tem leituras das últimas 24 h de uma cidade e o Open-Meteo responde
- **THEN** os slots faltantes são salvos com id determinístico e a resposta traz a série completa com `partial = false`

#### Scenario: Open-Meteo indisponível
- **WHEN** há lacuna e o Open-Meteo falha
- **THEN** a resposta é HTTP 200 com os pontos existentes e `partial = true`

#### Scenario: Coordenadas desconhecidas
- **WHEN** não há leitura prévia da cidade (ou as coordenadas são 0,0)
- **THEN** o sistema obtém latitude/longitude pelo clima atual antes de chamar o Open-Meteo

#### Scenario: Gap-fill reexecutado sobre slots já existentes
- **WHEN** o gap-fill é disparado para um intervalo cujos slots já foram persistidos anteriormente (ex.: após restart do serviço)
- **THEN** a persistência ignora os slots já existentes sem lançar erro de chave duplicada
- **AND** a resposta é HTTP 200 com a série completa, não HTTP 500
