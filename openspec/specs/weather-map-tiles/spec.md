# weather-map-tiles Specification

## Purpose
Servir as camadas meteorológicas do mapa (precipitação, vento, temperatura e pressão) a partir do próprio domínio, com a chave da OpenWeather adicionada só no servidor, cache local e proteção contra abuso.

## Requirements

### Requirement: Proxy de tiles meteorológicos
O nginx SHALL servir `GET /tiles/owm/<camada>/<z>/<x>/<y>.png` buscando o tile correspondente em `tile.openweathermap.org` e adicionando a chave no servidor. `<camada>` SHALL aceitar somente `precipitation_new`, `wind_new`, `temp_new` e `pressure_new`; `<z>`, `<x>` e `<y>` SHALL ser inteiros não negativos, com `<z>` entre 0 e 19. Qualquer outro caminho em `/tiles/` SHALL responder 404 sem chamar o provedor.

#### Scenario: Tile válido
- **WHEN** o mapa pede `/tiles/owm/temp_new/4/5/8.png`
- **THEN** a resposta é o PNG do provedor e nem a resposta nem a URL vista pelo browser contém a chave

#### Scenario: Camada fora da whitelist
- **WHEN** alguém pede `/tiles/owm/clouds_new/4/5/8.png`
- **THEN** a resposta é HTTP 404 e o provedor não é chamado

#### Scenario: Tentativa de injetar parâmetros
- **WHEN** alguém pede `/tiles/owm/temp_new/4/5/8.png?appid=outra`
- **THEN** a query string do cliente é descartada e o provedor recebe só a chave do servidor

### Requirement: Cache de tiles
Tiles com resposta 200 SHALL ficar em cache no nginx por 1 hora, com tamanho total limitado. Durante uma falha do provedor, inclusive 429 de cota esgotada, o nginx SHALL servir o tile em cache já expirado, se houver, e requisições simultâneas do mesmo tile SHALL gerar uma única busca ao provedor.

#### Scenario: Tile repetido
- **WHEN** dois usuários abrem a mesma área do mapa em menos de 1 hora
- **THEN** o segundo recebe o tile do cache, sem nova chamada ao provedor

#### Scenario: Provedor fora com cache expirado
- **WHEN** a OpenWeather está fora e existe uma cópia vencida do tile
- **THEN** o nginx serve a cópia vencida

### Requirement: Limite de tiles por IP e global
O nginx SHALL limitar requisições a `/tiles/` por IP (rajada compatível com o carregamento de uma tela de mapa) e SHALL aplicar também um teto global somando todos os IPs, respondendo 429 acima de qualquer um dos dois. Esse tráfego SHALL NÃO passar pelo gateway e SHALL NÃO disparar o bloqueio de 1 hora do frontend.

#### Scenario: Navegação normal no mapa
- **WHEN** o usuário arrasta o mapa e carrega cerca de 40 tiles em poucos segundos
- **THEN** todos os tiles são servidos sem 429

#### Scenario: Varredura automatizada
- **WHEN** um script pede centenas de tiles por segundo do mesmo IP
- **THEN** o excedente recebe HTTP 429

#### Scenario: Varredura distribuída
- **WHEN** muitos IPs somados ultrapassam o teto global
- **THEN** o excedente recebe HTTP 429, mesmo que cada IP esteja abaixo do limite individual

### Requirement: Chave só em tempo de execução
O nginx SHALL receber a chave da OpenWeather por variável de ambiente do container, em tempo de execução. A chave SHALL NÃO ser argumento de build de nenhuma imagem e SHALL NÃO aparecer em logs. Sem a chave, o nginx SHALL subir normalmente, registrar um aviso e responder 503 em `/tiles/owm/*`, mantendo o resto do site no ar.

#### Scenario: Inspeção da imagem
- **WHEN** alguém roda `docker history` na imagem do nginx
- **THEN** nenhuma camada contém a chave

#### Scenario: Chave ausente
- **WHEN** o nginx sobe sem `OPENWEATHER_API_KEY`
- **THEN** a home, os dashboards e `/api/*` funcionam, e `/tiles/owm/temp_new/4/5/8.png` responde 503
