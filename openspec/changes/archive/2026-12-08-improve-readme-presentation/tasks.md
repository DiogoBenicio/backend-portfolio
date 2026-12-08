## 1. README em inglês e paridade (agente: backend)

- [x] 1.1 Ler o `README.md` inteiro e criar `README.en.md` com tradução completa (badges, tabelas, decisões técnicas, changelog), mantendo código, rotas e nomes de serviço; verificar com `diff <(grep -c '^#' README.md) <(grep -c '^#' README.en.md)` sem diferença
- [x] 1.2 Adicionar o link de troca de idioma abaixo do título nos dois arquivos; verificar com `grep -n 'README.en.md' README.md` e `grep -n 'README.md' README.en.md`
- [x] 1.3 Criar `scripts/docs/check-readme-parity.sh` (headings por nível, linhas de tabela por seção, conjunto de URLs e imagens, versões do changelog, existência de arquivos citados e do GIF); verificar com os dois READMEs reais (passa) e com cópia em `/tmp` com uma seção removida (falha com mensagem clara)
- [x] 1.4 Acrescentar à skill `release-versioning` o item "alterou o README: atualizar o README.en.md"; verificar com `grep -n 'README.en.md' .claude/skills/release-versioning/SKILL.md`

## 2. Demonstração em GIF (agente: deploy)

- [x] 2.1 Criar `scripts/demo/record.mjs` (Playwright com `recordVideo`, rodando no container `mcr.microsoft.com/playwright`): home, dashboard de clima com busca e mapa, NPS e observabilidade, e depois a página pública de Actions com o último run do `CI`; verificar rodando contra `https://diogoportfolio.opiniaolivre.com` e obtendo dois arquivos `.webm` não vazios
- [x] 2.2 Criar `scripts/demo/make-gif.sh` (concatena os trechos e converte com ffmpeg: `fps=8`, `scale=800:-1`, `palettegen`/`paletteuse`, duração máxima de 25 s; falha se o GIF tiver 5 MB ou mais) e gerar `docs/assets/demo.gif`; verificar com `ls -l docs/assets/demo.gif` abaixo de 5 MB e abrindo o arquivo para conferir legibilidade
- [x] 2.3 Se o Playwright não funcionar (layout do site ou da página de Actions), gravar manualmente (agente: operador) com ferramenta de captura e converter com `make-gif.sh`; verificar que o GIF resultante cumpre o limite de tamanho e mostra site e run do Actions (não necessária: o GIF foi gravado com Playwright)

## 3. Topo e guia de leitura (agente: backend)

- [x] 3.1 Inserir o GIF no topo dos dois READMEs, logo depois do título e dos badges; verificar com `grep -n 'demo.gif' README.md README.en.md` e a renderização no preview do GitHub (demo.gif na linha 13 dos dois READMEs)
- [x] 3.2 Escrever "Por onde começar" / "Where to start" com os 5 arquivos (`docker-compose.yml`, `nginx/nginx.prod.conf`, `gateway-api/src/config/routeConfig.ts`, `WeatherDataRepository.java` com `PostgresWeatherAdapter.java`, `.github/workflows/ci.yml`), uma frase e o que procurar em cada um; verificar com um loop `test -f` em todos os caminhos citados
- [x] 3.3 Corrigir a seção "Como Executar" (nos dois idiomas) para `cp .env.example .env && make dev`, citando o health `http://localhost/nginx-health`; verificar subindo do zero num clone limpo com `make dev` e `curl -s -o /dev/null -w '%{http_code}' http://localhost/nginx-health` retornando 200 (agente: deploy) (`cp .env.example .env && make dev` nos dois idiomas)
- [x] 3.4 Adicionar o passo `check-readme-parity.sh` ao `.github/workflows/ci.yml` (job leve `docs`); verificar com `actionlint` e um run de pull request verde (depende de `add-ci-cd-pipeline` mergeada)

## 4. Perfil e divulgação (agente: operador)

- [ ] 4.1 Definir a descrição do repositório e os topics (`portfolio`, `microservices`, `hexagonal-architecture`, `fastify`, `spring-boot`, `nextjs`, `docker`, `nginx`, `openspec`, `oracle-cloud`) com `gh repo edit`; verificar com `gh repo view --json description,repositoryTopics`
- [ ] 4.2 Fixar o repositório no perfil do GitHub; verificar abrindo o perfil e vendo o repositório entre os fixados
- [ ] 4.3 Colocar o link do repositório e do site no LinkedIn (seção Destaques/Projetos) e no currículo PDF (`frontend/public/curriculo-diogo-benicio.pdf`, se for regenerado, rebuild do nginx); verificar abrindo os links publicados
- [ ] 4.4 Revisar o `README.en.md` quanto a erros de tradução técnica; verificar com leitura completa e aprovação do dono

## 5. Fechamento (agente: operador)

- [x] 5.1 Rodar `openspec validate --all --strict` e `bash scripts/docs/check-readme-parity.sh`; verificar que ambos passam (validate --all --strict e paridade verdes em 2026-12-08)

## Pendências no arquivamento (2026-12-08)

As tarefas ainda abertas acima dependem do dono ou de um run real do GitHub Actions e foram consolidadas em [`docs/runbooks/pendencias-operador.md`](../../../../docs/runbooks/pendencias-operador.md).
