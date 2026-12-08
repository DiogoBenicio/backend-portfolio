## ADDED Requirements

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
