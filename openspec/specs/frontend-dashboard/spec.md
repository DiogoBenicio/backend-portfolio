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

### Requirement: Resiliência a falhas de API no dashboard
Os dashboards SHALL tratar explicitamente os estados de carregamento e de erro de cada consulta e SHALL NÃO deixar que uma falha de query (erro de rede, timeout ou resposta HTTP de erro) derrube a página inteira. Uma query que falha SHALL resultar num estado de erro visível e recuperável (ex.: mensagem em pt-BR com ação de "tentar novamente"), nunca numa exceção não capturada que renderize a tela de "Application error".

#### Scenario: Timeout numa consulta do painel de clima
- **WHEN** uma chamada de `/dashboard/weather` estoura o timeout do cliente ou recebe HTTP 500/502
- **THEN** o painel exibe um estado de erro em pt-BR com opção de tentar novamente
- **AND** o restante da página continua renderizado, sem a tela "Application error: a client-side exception"

#### Scenario: Falha parcial não propaga para a árvore inteira
- **WHEN** uma das queries da página (clima atual, previsão, sensores, mapa ou nps) falha enquanto as demais respondem
- **THEN** apenas o bloco correspondente mostra erro
- **AND** os blocos que responderam continuam exibidos normalmente

#### Scenario: Rate limit da própria API
- **WHEN** uma consulta retorna erro de limite (`RateLimitError` / HTTP 429)
- **THEN** o painel exibe a mensagem de limite excedido em pt-BR
- **AND** a página NÃO fica silenciosamente vazia

### Requirement: Error Boundary de rota do dashboard
As rotas de dashboard SHALL ter um Error Boundary de rota que capture qualquer exceção de renderização remanescente e apresente uma tela de erro amigável em pt-BR com ação de recuperação (recarregar/voltar), em vez da tela de erro padrão do runtime.

#### Scenario: Exceção não prevista durante a renderização
- **WHEN** ocorre uma exceção não tratada ao renderizar uma rota de dashboard
- **THEN** o Error Boundary de rota exibe uma mensagem de erro amigável em pt-BR com ação de recuperação
- **AND** o usuário consegue retornar a um estado funcional sem recarregar manualmente a aba

### Requirement: Área administrativa
O frontend SHALL oferecer `/admin` com formulário de login e, autenticado, as ações de remover avaliação NPS, atualizar o clima de uma cidade e popular uma data, todas via `/api/*`. As páginas públicas SHALL NÃO exibir botões de remover avaliação nem de popular data, e `/admin` SHALL ter `noindex` e não constar nos links de navegação.

#### Scenario: Login e remoção
- **WHEN** o administrador entra em `/admin` e remove uma avaliação
- **THEN** a chamada `DELETE /api/nps/responses/:id` leva `Authorization` e a lista é atualizada

#### Scenario: Página pública
- **WHEN** um visitante abre `/dashboard/nps`
- **THEN** a lista de avaliações aparece sem botão de remover

### Requirement: Token de acesso só em memória
O frontend SHALL manter o access token apenas em variável de módulo, SHALL NÃO gravá-lo em `localStorage`, `sessionStorage`, cookie legível ou URL, e SHALL restaurar a sessão por refresh silencioso ao abrir `/admin`. Um 401 em rota protegida SHALL causar um único refresh e uma repetição da chamada; se falhar, SHALL voltar ao login.

#### Scenario: Recarregar a página
- **WHEN** o administrador recarrega `/admin` com o cookie de refresh válido
- **THEN** a sessão é restaurada sem pedir senha e nada de token aparece no armazenamento do navegador

#### Scenario: Refresh expirado
- **WHEN** o refresh falha com 401
- **THEN** a tela de login é exibida com a mensagem "Sessão expirada"
