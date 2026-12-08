## Purpose

Manter a documentação de engenharia do repositório verdadeira, padronizada e rastreável, incluindo a porta de entrada que é o README para quem avalia o projeto.

## ADDED Requirements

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
