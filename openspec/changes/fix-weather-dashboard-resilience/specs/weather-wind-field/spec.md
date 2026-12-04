# Spec Delta

## MODIFIED Requirements

### Requirement: Cache de 10 minutos
O resultado do campo de vento SHALL ser reutilizado por 10 minutos a partir da última busca; depois disso a próxima requisição SHALL buscar dados novos. O cache SHALL ser seguro sob concorrência: requisições simultâneas com o cache expirado ou vazio SHALL NÃO disparar buscas duplicadas ao provedor.

#### Scenario: Consultas repetidas
- **WHEN** dois usuários pedem o campo de vento com 3 minutos de diferença
- **THEN** a segunda resposta vem do cache, sem nova chamada à OpenWeather

#### Scenario: Cache expirado
- **WHEN** a última busca tem mais de 10 minutos
- **THEN** a requisição busca dados novos e renova o cache

#### Scenario: Requisições simultâneas com cache frio
- **WHEN** duas requisições chegam ao mesmo tempo com o cache expirado ou vazio
- **THEN** apenas uma busca ao provedor é disparada
- **AND** ambas as respostas usam o mesmo resultado recém-buscado
