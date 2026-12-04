## ADDED Requirements

### Requirement: Nenhum segredo no bundle
O build do frontend SHALL NÃO receber nem embutir chaves de API ou outros segredos. Nenhuma variável `NEXT_PUBLIC_*` SHALL conter segredo, e o resultado do build SHALL ser verificado contra a presença da chave da OpenWeather.

#### Scenario: Verificação do build
- **WHEN** o build estático termina
- **THEN** uma busca pela chave da OpenWeather nos arquivos gerados não encontra nenhuma ocorrência

### Requirement: Mapa e busca sem chamadas diretas ao provedor
A busca de cidades, o geocoding reverso do clique no mapa, o clima do marcador e as camadas meteorológicas SHALL usar apenas `/api/weather/*` e `/tiles/owm/*` do próprio domínio. Essas funções SHALL estar disponíveis sem depender de configuração no build.

#### Scenario: Camadas do mapa
- **WHEN** o usuário ativa a camada de temperatura
- **THEN** o browser carrega tiles de `/tiles/owm/temp_new/...` no mesmo domínio e nenhuma requisição vai para `openweathermap.org` com `appid`

#### Scenario: Autocomplete
- **WHEN** o usuário digita "Recif" na busca
- **THEN** as sugestões vêm de `/api/weather/geocode?q=Recif`
