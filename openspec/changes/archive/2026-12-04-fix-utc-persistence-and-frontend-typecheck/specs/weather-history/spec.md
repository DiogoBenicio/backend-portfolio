## ADDED Requirements

### Requirement: Instantes persistidos independentes do fuso do processo
Toda leitura persistida (gap-fill, carga de data e seed) SHALL guardar o instante exato da medição. O mesmo instante SHALL voltar nas consultas, qualquer que seja o fuso configurado no processo da weather-api. Uma leitura gravada e lida de volta SHALL ter o mesmo instante e o mesmo id determinístico.

#### Scenario: Processo fora de UTC
- **WHEN** a weather-api roda com o fuso `America/Sao_Paulo` e persiste uma leitura de `2025-08-01T15:00:00Z`
- **THEN** uma consulta de `/sensors` que cobre esse horário devolve o ponto com timestamp `2025-08-01T15:00:00Z`, não `18:00:00Z`

#### Scenario: Reexecução no mesmo slot
- **WHEN** um slot já persistido é gravado de novo com o processo fora de UTC
- **THEN** o slot é reconhecido como já existente, sem segundo registro, e o instante armazenado continua o original
