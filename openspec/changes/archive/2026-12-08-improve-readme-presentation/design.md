## Context

O `README.md` tem ~290 linhas em pt-BR: badges, "O que este projeto demonstra", números, stack, arquitetura de segurança, CI/CD com Mermaid, decisões técnicas, arquiteturas por projeto, decisão Postgres vs Elasticsearch, como executar e changelog. Não há `docs/`. O README manda rodar `docker compose up --build -d`, mas o fluxo real de dev é `make dev` (`NGINX_CONF=nginx.dev.conf`), necessário para os tiles do mapa. Produção: `https://diogoportfolio.opiniaolivre.com`. O CI roda no GitHub Actions (change `add-ci-cd-pipeline`). Motivação: ver proposal.md.

## Goals / Non-Goals

**Goals:** README bilíngue sem divergência silenciosa; demo que carrega rápido e mostra o sistema vivo; caminho de leitura de 5 minutos; perfil do GitHub coerente.
**Non-Goals:** tradução automática contínua; vídeo hospedado fora do repositório.

## Decisions

**D1 — Dois arquivos (`README.md` pt-BR e `README.en.md`), com link de idioma no topo.**
Alternativas: README só em inglês (o dono e a banca primária são brasileiros; a spec e o fluxo do repositório são pt-BR); um arquivo bilíngue (longo demais, ilegível); i18n por pasta `docs/en/`. Escolha: dois arquivos na raiz, o GitHub renderiza o `README.md` por padrão e o link `[English](README.en.md) | Português` fica logo abaixo do título nos dois. O `README.en.md` é tradução completa, inclusive changelog e tabelas; termos de código, rotas e nomes de serviço não mudam.

**D2 — Paridade garantida por script estrutural no CI, não por tradução automática.**
Contexto: sem verificação, o inglês envelhece no primeiro commit que mexe só no português. Alternativas: confiar na regra de processo; gerar o inglês por LLM no CI (não determinístico, custo, segredos). Escolha: `check-readme-parity.sh` compara os dois arquivos em quatro dimensões: número de headings por nível, número de linhas de tabela por seção, conjunto de URLs e imagens (devem ser idênticos, exceto o link de idioma) e conjunto de versões do changelog. Não compara texto. Mais a regra de processo e o item de checklist da skill `release-versioning`. Consequência: pega o esquecimento estrutural, não uma frase desatualizada; a revisão humana cobre o resto.

**D3 — Demo: script Playwright com gravação de vídeo + ffmpeg, plano B manual.**
Alternativas: gravação manual (não reproduzível, envelhece quando o site muda); asciinema (só terminal, não mostra o site); mp4 incorporado (GitHub não incorpora vídeo de repositório em README com a mesma confiabilidade do GIF). Escolha: `scripts/demo/record.mjs` roda no container oficial do Playwright, abre o site em produção (ou `http://localhost` com `make dev`), percorre: home, dashboard de clima (busca de cidade e mapa), NPS e observabilidade, e depois abre a página pública de Actions do repositório e o último run do `CI` com os jobs verdes (página pública, sem login). `make-gif.sh` concatena os dois trechos e converte com ffmpeg (`fps=8`, `scale=800`, `palettegen`/`paletteuse`, `loop 0`), até 25 s, meta < 5 MB (validada no script, que falha acima de 5 MB). Se o tamanho estourar, reduz fps e largura; se o Playwright quebrar por mudança de layout, o operador grava manualmente (Peek/ScreenToGif) e converte com o mesmo `make-gif.sh`. Consequência: a demo pode ser regenerada a cada release.

**D4 — Seção "Por onde começar" com 5 arquivos reais, ordem de leitura de 5 minutos.**
Escolha, após inspecionar o repositório: (1) `docker-compose.yml`, para a topologia e os limites de memória; (2) `nginx/nginx.prod.conf`, entrada única, TLS, CSP e tiles; (3) `gateway-api/src/config/routeConfig.ts`, a reescrita de rotas que liga o público ao interno; (4) `weather-api/src/main/java/com/portfolio/weatherapi/domain/port/out/WeatherDataRepository.java` junto de `adapter/out/postgres/PostgresWeatherAdapter.java`, a hexagonal em prática (a troca Elasticsearch → PostgreSQL); (5) `.github/workflows/ci.yml`, a entrega contínua. Cada item com uma frase do que ele prova e o que procurar. Alternativa: apontar para `openspec/specs/`; fica como link de apoio ("o comportamento está especificado em `openspec/specs/`"), não entra nos 5. Os caminhos são verificados por um passo do script de paridade (arquivo existe).

**D5 — Rodar local em 1 comando: `make dev`.**
O README atual manda `docker compose up --build -d`; para o mapa completo o certo é `make dev` (nginx de dev com proxy de tiles). Escolha: documentar `cp .env.example .env && make dev` (pré-requisitos: Docker e chave da OpenWeather) e a URL `http://localhost`. Fica registrado que, no WSL, `localhost:80` pode não alcançar o nginx; o README cita o health `http://localhost/nginx-health` como teste.

**D6 — Apresentação no GitHub é tarefa de operador.**
Descrição, topics (`portfolio`, `microservices`, `hexagonal-architecture`, `fastify`, `spring-boot`, `nextjs`, `docker`, `nginx`, `openspec`, `oracle-cloud`), repositório fixado no perfil e links em LinkedIn e currículo exigem a conta do dono e não são versionáveis; entram como tarefas com verificação visual (`gh repo view --json description,repositoryTopics`).

**D7 — Capability `engineering-docs`, requisitos ADDED com nomes próprios.**
A change `add-incident-postmortems` cria a mesma capability. Aqui os requisitos têm nomes distintos ("README bilíngue em paridade", "Demonstração visual no topo do README", "Guia de leitura para avaliadores"); com tudo ADDED, a ordem de arquivamento é livre.

## Risks / Trade-offs

- [GIF acima de 5 MB ou ilegível] → script falha acima do limite, com ajustes de fps/largura e duração máxima de 25 s.
- [Demo gravada contra produção mostrar dado instável ou 429] → rodar fora de pico, caminhos curtos, e o script espera elementos (não tempos fixos); o plano B manual existe.
- [Página de Actions muda de layout] → gravação por vídeo da página inteira, sem seletores frágeis além do link do último run.
- [README em inglês divergir] → script de paridade no CI e checklist de release.
- [Tradução com erros técnicos] → termos de código intactos; revisão do dono antes do merge.

## Migration Plan

README.en.md e script primeiro (sem a demo), depois a demo, depois o topo e a seção nova nos dois idiomas, depois as tarefas de operador. Rollback: reverter o commit; o GIF é um arquivo isolado.

## Open Questions

- Gravar contra produção ou contra `make dev` local? A tarefa 2.2 decide pelo primeiro (mostra o site real); a escolha não muda specs nem tarefas.
