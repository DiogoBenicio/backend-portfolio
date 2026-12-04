# weather-geocoding Specification

## Purpose
Permitir que o frontend encontre cidades por nome e descubra a cidade mais próxima de um ponto do mapa sem acessar a OpenWeather diretamente, mantendo a chave do provedor só no servidor.

## Requirements

### Requirement: Busca de cidades por nome
A weather-api SHALL responder `GET /api/v1/weather/geocode?q=` com até 6 cidades `{ name, localName, country, state, latitude, longitude }` obtidas do geocoding da OpenWeather, sem repetir o mesmo nome normalizado (sem acento, minúsculo) no mesmo país. `q` SHALL passar por `trim()` e então ter de 2 a 100 caracteres, aceitando letras de qualquer alfabeto, marcas diacríticas, dígitos, espaço e `,.'-`.

#### Scenario: Busca com resultados
- **WHEN** o frontend pede `GET /api/weather/geocode?q=Uberl`
- **THEN** a resposta é HTTP 200 com uma lista de até 6 cidades, cada uma com nome, país e coordenadas

#### Scenario: Resultados duplicados no provedor
- **WHEN** a OpenWeather devolve "São Paulo, BR" duas vezes com coordenadas diferentes
- **THEN** a lista contém só a primeira ocorrência

#### Scenario: Cidade fora do alfabeto latino básico
- **WHEN** o frontend busca `Łódź` ou `İstanbul`
- **THEN** a busca é aceita e encaminhada ao provedor

#### Scenario: Termo com símbolos
- **WHEN** o frontend envia `q=<script>`
- **THEN** a resposta é HTTP 400 de validação

#### Scenario: Termo curto demais
- **WHEN** o frontend envia `q=a`
- **THEN** a resposta é HTTP 400 de validação e a OpenWeather não é chamada

#### Scenario: Nenhuma cidade encontrada
- **WHEN** a OpenWeather não encontra nada para o termo
- **THEN** a resposta é HTTP 200 com lista vazia

### Requirement: Cidade mais próxima de um ponto
A weather-api SHALL responder `GET /api/v1/weather/geocode/reverse?lat=&lon=` com uma lista de no máximo 1 cidade no mesmo formato da busca. `lat` SHALL estar entre -90 e 90 e `lon` entre -180 e 180. Um ponto sem cidade próxima (oceano) SHALL resultar em lista vazia.

#### Scenario: Clique em área urbana
- **WHEN** o frontend pede o reverso de `lat=-18.91&lon=-48.27`
- **THEN** a resposta é HTTP 200 com `[{ "name": "Uberlândia", "country": "BR", ... }]`

#### Scenario: Clique no oceano
- **WHEN** o provedor não devolve cidade para o ponto
- **THEN** a resposta é HTTP 200 com `[]`

#### Scenario: Latitude inválida
- **WHEN** o frontend envia `lat=95`
- **THEN** a resposta é HTTP 400 de validação

### Requirement: Cache de geocoding
Respostas de geocoding SHALL ser reutilizadas por 24 horas para o mesmo termo normalizado (busca) ou para as mesmas coordenadas arredondadas a 2 casas decimais (reverso). O cache SHALL ter tamanho máximo limitado, descartando as entradas mais antigas.

#### Scenario: Mesmo termo duas vezes
- **WHEN** dois usuários buscam "recife" e "Recife " no mesmo dia
- **THEN** só a primeira busca chama a OpenWeather

### Requirement: Falhas do provedor no geocoding
Falhas da OpenWeather no geocoding SHALL seguir o mesmo mapeamento de erros do clima atual (401, 429, 502, 504), com mensagem em pt-BR e sem expor a chave nem a URL do provedor.

#### Scenario: Cota esgotada
- **WHEN** a OpenWeather responde 429 a uma busca
- **THEN** a resposta é HTTP 429 com "Limite da API externa atingido. Tente novamente em instantes."
