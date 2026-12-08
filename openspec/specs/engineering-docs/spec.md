# engineering-docs Specification

## Purpose

Manter a documentação de engenharia do repositório verdadeira, padronizada e rastreável, começando pelo registro blameless de incidentes de produção.

## Requirements

### Requirement: Post-mortem de incidente de produção
Todo incidente de produção corrigido SHALL gerar um post-mortem em `docs/postmortems/` em até 7 dias corridos depois da correção publicada, usando o template do repositório. Incidente é comportamento errado visível a visitantes ou exposição de segredo.

#### Scenario: Correção de incidente publicada
- **WHEN** uma correção de incidente de produção é publicada na `main`
- **THEN** existe um arquivo `PM-NNN-*.md` com a data da correção na linha do tempo, criado em até 7 dias

#### Scenario: Bug achado antes do deploy
- **WHEN** um bug é encontrado em revisão e corrigido antes de chegar à produção
- **THEN** nenhum post-mortem é exigido

### Requirement: Template blameless
Cada post-mortem SHALL conter as seções Resumo, Impacto, Linha do tempo, Causa raiz, O que funcionou e Ações, escritas sobre sistemas e decisões e sem atribuir culpa a pessoas. Fatos não medidos SHALL ser declarados como "não medido", sem estimativa inventada.

#### Scenario: Seção faltando
- **WHEN** um `PM-*.md` não tem a seção "Causa raiz"
- **THEN** o script `check-postmortems.sh` falha apontando o arquivo e a seção

#### Scenario: Impacto sem dado
- **WHEN** o histórico não permite saber quantos visitantes foram afetados
- **THEN** o post-mortem escreve "não medido" e registra uma ação para medir

### Requirement: Ações de post-mortem rastreáveis
Cada ação de um post-mortem SHALL ter ID, responsável (dono) e status `feito` ou `aberto`; ação `feito` SHALL citar a evidência (commit, change ou arquivo). Ação `aberto` SHALL aparecer no índice.

#### Scenario: Ação sem dono
- **WHEN** uma linha da tabela de ações tem o dono vazio
- **THEN** o script `check-postmortems.sh` falha apontando a ação

#### Scenario: Ação concluída
- **WHEN** a ação "guard de build contra `appid=`" é marcada `feito`
- **THEN** a linha cita o commit ou o arquivo que a implementa

### Requirement: Índice de post-mortems
O arquivo `docs/postmortems/README.md` SHALL listar todos os post-mortems com ID, título, data do incidente, serviço afetado e quantidade de ações abertas, e o `README.md` principal SHALL linkar para ele.

#### Scenario: Post-mortem fora do índice
- **WHEN** existe `docs/postmortems/PM-003-*.md` que não aparece no índice
- **THEN** o script `check-postmortems.sh` falha apontando o arquivo

#### Scenario: Visitante do repositório
- **WHEN** alguém abre o `README.md` principal
- **THEN** encontra um link para `docs/postmortems/README.md`

### Requirement: Post-mortems iniciais do histórico
O repositório SHALL conter os post-mortems PM-001 (gateway devolvendo 500 no lugar de 429) e PM-002 (chave da OpenWeather exposta no browser), cada fato da linha do tempo citando commit ou change arquivada.

#### Scenario: Linha do tempo verificável
- **WHEN** um revisor confere o PM-001
- **THEN** a correção `b6d1a99` e a data 2026-12-04 constam e `git show b6d1a99` confirma a descrição da causa

#### Scenario: Prevenção registrada
- **WHEN** um revisor confere o PM-002
- **THEN** o guard de build do `nginx/Dockerfile` e o mascaramento `%replace` do Logback aparecem como ações `feito` com evidência

### Requirement: README bilíngue em paridade
O repositório SHALL ter `README.md` (pt-BR) e `README.en.md` (inglês) com a mesma estrutura de headings, tabelas, links e versões de changelog, e link de troca de idioma no topo dos dois. Toda change que altera o `README.md` SHALL atualizar o `README.en.md` no mesmo pull request.

#### Scenario: Seção nova só em português
- **WHEN** um pull request adiciona uma seção `##` ao `README.md` e não ao `README.en.md`
- **THEN** o script `check-readme-parity.sh` falha no CI apontando a diferença de headings

#### Scenario: Troca de idioma
- **WHEN** um visitante abre o `README.md` ou o `README.en.md`
- **THEN** vê no topo um link para a outra versão que aponta para um arquivo existente

### Requirement: Demonstração visual no topo do README
Os dois READMEs SHALL exibir, antes da primeira seção de conteúdo, o arquivo `docs/assets/demo.gif` com menos de 5 MB, mostrando a navegação no site e um run do GitHub Actions. O repositório SHALL conter o script que o regenera.

#### Scenario: Tamanho do GIF
- **WHEN** o GIF é regenerado por `scripts/demo/make-gif.sh`
- **THEN** o script falha se o arquivo tiver 5 MB ou mais

#### Scenario: Imagem referenciada existe
- **WHEN** o script de paridade roda
- **THEN** falha se o caminho do GIF referenciado nos READMEs não existir

### Requirement: Guia de leitura para avaliadores
Os dois READMEs SHALL ter a seção "Por onde começar" (em inglês, "Where to start") com 3 a 5 arquivos reais do repositório, cada um com uma frase sobre o que demonstra, e o comando único para rodar o sistema localmente.

#### Scenario: Arquivo citado inexistente
- **WHEN** um arquivo citado na seção é renomeado e o README não é atualizado
- **THEN** o script `check-readme-parity.sh` falha apontando o caminho que não existe

#### Scenario: Subir o projeto
- **WHEN** um avaliador segue a seção com Docker instalado e `.env` preenchido
- **THEN** o comando documentado sobe a stack e `http://localhost/nginx-health` responde 200
