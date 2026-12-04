# frontend-dashboard Specification

## Purpose
Apresentar o portfólio: landing page e dashboards de clima, mapa, NPS e ecossistema, construídos em Next.js 14 como site estático servido pelo Nginx, consumindo apenas `/api/*` com cache no cliente.

## Requirements

### Requirement: Site estático
O frontend SHALL ser gerado como static export (sem SSR, Server Actions ou API routes) e servido pelo Nginx a partir da imagem nginx. Rotas SHALL resolver `/<rota>`, `/<rota>.html` e `/<rota>/index.html`; caminho inexistente SHALL responder 404.

#### Scenario: Acesso direto a um dashboard
- **WHEN** o usuário abre `https://<domínio>/dashboard/nps` diretamente
- **THEN** o Nginx serve `dashboard/nps.html`

### Requirement: Páginas
O frontend SHALL oferecer `/` (landing com apresentação, stack, links de GitHub e LinkedIn e versão atual), `/dashboard/weather` (clima atual, previsão, gráficos de sensores, calendário e busca de cidade), `/dashboard/map` (mapa Leaflet com camadas de vento, chuva e fronteiras), `/dashboard/nps` (formulário de avaliação, resumo e lista de respostas) e `/dashboard/ecosystem` (diagrama da arquitetura, status dos serviços e métricas ao vivo).

#### Scenario: Envio de avaliação
- **WHEN** o visitante escolhe a nota 10 e envia o formulário NPS
- **THEN** a avaliação é enviada para `/api/nps/responses` e a tela de agradecimento é exibida

### Requirement: Acesso a dados só via gateway
Toda consulta às APIs do portfólio SHALL usar caminhos relativos `/api/*`. O frontend SHALL NÃO chamar weather-api ou nps-api diretamente. Chamadas a serviços públicos de terceiros (tiles de mapa, GeoJSON, IBGE) SHALL estar autorizadas na CSP.

#### Scenario: Consulta de NPS
- **WHEN** a página de NPS carrega
- **THEN** o browser chama `/api/nps/summary` no mesmo domínio

### Requirement: Cache e polling no cliente
As consultas SHALL usar TanStack Query com `staleTime` padrão de 60 s, sem refetch ao focar a janela, com: clima atual, previsão e calendário 5 min; sensores, histórico e campo de vento 10 min; NPS 30 s com refetch a cada 60 s; health dos serviços refetch a cada 30 s; métricas a cada 5 s. Uma consulta em erro SHALL parar seu polling.

#### Scenario: Troca de página e volta
- **WHEN** o usuário sai e volta ao dashboard de clima em menos de 5 minutos
- **THEN** o clima atual é exibido do cache sem nova chamada

### Requirement: Status dos serviços
O dashboard de ecossistema SHALL checar `/nginx-health`, o health do gateway, da weather-api e da nps-api com timeout de 4 s, classificando cada um como `online`, `degraded` ou `offline` e mostrando a latência.

#### Scenario: Serviço fora
- **WHEN** a nps-api não responde em 4 s
- **THEN** o cartão da nps-api aparece como `offline`

### Requirement: Tema
O frontend SHALL usar tema escuro por padrão, com alternância manual para claro e sem seguir o tema do sistema operacional.

#### Scenario: Primeira visita
- **WHEN** um visitante abre o site pela primeira vez com o sistema em modo claro
- **THEN** o site aparece em tema escuro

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
