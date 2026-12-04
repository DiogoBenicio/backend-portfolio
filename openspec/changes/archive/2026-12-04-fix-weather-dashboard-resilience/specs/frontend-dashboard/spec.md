# Spec Delta

## ADDED Requirements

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
