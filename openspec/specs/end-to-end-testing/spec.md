# end-to-end-testing Specification

## Purpose

Garante, com Playwright, que os fluxos principais do visitante e do administrador funcionam na stack real (nginx, gateway, APIs e Postgres), com a OpenWeather substituída por um stub WireMock no CI, e mantém um smoke somente leitura que roda contra produção após o deploy sem gravar nada.

## Requirements

### Requirement: Suíte end-to-end isolada
O repositório SHALL ter um pacote `e2e/` com dependências próprias e Playwright, cobrindo pelo browser os fluxos buscar cidade e ver o clima atual, e enviar avaliação NPS e vê-la na lista e no resumo. Os testes SHALL acessar a aplicação só pela origem do Nginx e SHALL NÃO chamar weather-api, nps-api nem o banco diretamente.

#### Scenario: Busca de cidade
- **WHEN** o teste busca "Recife" em `/dashboard/weather` e escolhe a sugestão
- **THEN** o card de clima atual mostra os valores devolvidos pelo provedor simulado

#### Scenario: Avaliação NPS
- **WHEN** o teste envia uma nota com um nome único e abre `/dashboard/nps`
- **THEN** a avaliação aparece na lista e o total do resumo aumenta em 1

### Requirement: Falha de API não derruba o painel
Um teste SHALL simular erro 500 numa consulta do painel de clima e verificar que o bloco afetado mostra o estado de erro em pt-BR com "tentar novamente", sem "Application error", e que os demais blocos continuam renderizados.

#### Scenario: Clima atual com HTTP 500
- **WHEN** a chamada de clima atual responde 500 durante o teste
- **THEN** só o bloco de clima mostra erro recuperável e a busca de cidade segue utilizável

### Requirement: Provedor externo simulado no CI
No CI a suíte SHALL rodar contra a stack real do compose com a OpenWeather substituída por um stub em container, usando uma chave fictícia. O CI SHALL NÃO usar chave real nem chamar provedores externos, e o browser dos testes SHALL bloquear requisições a origens diferentes da aplicação.

#### Scenario: CI sem segredo
- **WHEN** o job `e2e` roda num fork sem nenhum secret
- **THEN** a stack sobe, a suíte executa e nenhuma chamada sai para a OpenWeather

#### Scenario: Origem externa
- **WHEN** a página tenta carregar um recurso de outro domínio durante o teste
- **THEN** a requisição é abortada e o teste não depende dela

### Requirement: Job E2E no CI com artefatos de falha
O workflow `CI` SHALL ter um job `e2e` que sobe a stack com `docker compose`, espera os health checks e roda a suíte completa. Em falha SHALL publicar trace, vídeo, screenshots, o relatório HTML e os logs dos containers como artefatos. A falha do job SHALL impedir o deploy.

#### Scenario: Teste E2E quebrado
- **WHEN** um fluxo do browser falha num pull request
- **THEN** o run termina vermelho, os artefatos de falha ficam disponíveis e o job de deploy não executa

### Requirement: Smoke de produção somente leitura
Depois do smoke HTTP, o job de deploy SHALL executar a suíte `@smoke` contra `https://$PROD_DOMAIN`. Ela SHALL usar só `GET`, `HEAD` e `OPTIONS`, SHALL falhar se qualquer requisição de escrita for emitida e SHALL NÃO enviar avaliações, remover dados, popular datas nem usar credenciais. A falha SHALL deixar o run vermelho.

#### Scenario: Páginas principais no ar
- **WHEN** o deploy termina e a suíte `@smoke` roda
- **THEN** a landing, `/dashboard/nps` e `/dashboard/ecosystem` carregam com dados e sem "Application error"

#### Scenario: Escrita acidental
- **WHEN** um teste `@smoke` emite um `POST` a `/api/*`
- **THEN** o teste falha antes de a requisição sair do browser
