## Why

O README é o primeiro (e muitas vezes o único) contato de quem avalia o portfólio, e hoje ele só existe em português, não tem nenhuma imagem do sistema funcionando e não diz por onde começar a ler o código. Um recrutador internacional ou um avaliador com pouco tempo precisa entender a arquitetura em cinco minutos e ver o sistema em ação sem subir nada.

## What Changes

- `README.en.md`, versão em inglês com o mesmo conteúdo do `README.md`, e link de troca de idioma no topo dos dois.
- GIF curto de demonstração (`docs/assets/demo.gif`, menor que 5 MB) no topo dos dois READMEs: navegação pelo site em produção e um run do GitHub Actions. Gerado por script Playwright com vídeo e conversão por ffmpeg; gravação manual como plano B.
- Seção "Por onde começar" (e "Where to start") com 5 arquivos reais para entender a arquitetura em 5 minutos e o comando único para rodar local (`make dev`).
- Script `scripts/docs/check-readme-parity.sh`, executado no CI, que detecta divergência estrutural entre os dois READMEs.
- Ações do operador no GitHub e fora dele: descrição e topics do repositório, repositório fixado no perfil, link no LinkedIn e no currículo.
- Regra de processo: toda change que altera o `README.md` atualiza o `README.en.md`.

### Fora de escopo

- Traduzir `CLAUDE.md`, specs do OpenSpec, `architecture.md` dos serviços ou a interface do site.
- Site de documentação, GitHub Pages ou vídeo longo com narração.
- Reescrever o conteúdo técnico do README (só reorganização do topo e as seções novas).
- Serviços afetados: nenhum em tempo de execução (nginx, frontend, gateway-api, nps-api, weather-api, postgres e infra não mudam).

## Capabilities

### New Capabilities
- `engineering-docs`: documentação de engenharia do repositório que precisa permanecer verdadeira e rastreável; esta change acrescenta os requisitos do README (paridade de idiomas, demo visual e guia de leitura). A change `add-incident-postmortems` também cria essa capability, com requisitos de nomes diferentes.

### Modified Capabilities

## Impact

- Novos: `README.en.md`, `docs/assets/demo.gif`, `scripts/demo/record.mjs` (Playwright), `scripts/demo/make-gif.sh` (ffmpeg), `scripts/docs/check-readme-parity.sh`.
- Alterados: `README.md` (topo, seção "Por onde começar", link de idioma), `.github/workflows/ci.yml` (passo de paridade, depende de `add-ci-cd-pipeline`), `.claude/skills/release-versioning/SKILL.md` (item de checklist).
- Dependência de dev: Playwright, usado via container `mcr.microsoft.com/playwright`, sem entrar no `package.json` de nenhum serviço.
- Peso do repositório: +5 MB no máximo (um binário), sem efeito na VM, no build das imagens (o `.dockerignore` não precisa mudar: `docs/` não entra no contexto de nenhum serviço) nem em runtime.
