## 1. Template e estrutura (agente: backend)

- [x] 1.1 Criar `docs/postmortems/TEMPLATE.md` com as seções Resumo, Impacto, Linha do tempo, Causa raiz, Detecção, O que funcionou, O que não funcionou, Ações (tabela ID, ação, dono, status, evidência) e Lições, mais um aviso de linguagem blameless; verificar com `grep -c '^## ' docs/postmortems/TEMPLATE.md` igual a 9
- [x] 1.2 Criar `docs/postmortems/README.md` com o que é um post-mortem, a regra dos 7 dias, o link para o template e a tabela de índice (ID, título, data, serviço, ações abertas); verificar que o arquivo renderiza sem links quebrados com `grep -o '](\./[^)]*)' docs/postmortems/README.md` apontando para arquivos existentes

## 2. PM-001: gateway devolvia 500 em vez de 429 (agente: backend)

- [x] 2.1 Reunir os fatos: `git show b6d1a99`, `git show 78e1d85 -- gateway-api/src/server.ts`, `git show 41be6ee --stat`, `git log -S"Muitas requisições" -- frontend` e a spec `rate-limiting`; verificar anotando hash, data e arquivo de cada fato citado
- [x] 2.2 Determinar a janela de exposição com `git log -S"statusCode" -- gateway-api/src/server.ts` e as tags v1.0.0 a v1.2.0 (deploy em produção desde 2026-05-21); verificar que o texto separa o que o git prova (commits, datas) do que não está medido (quantidade de 500 servidos)
- [x] 2.3 Escrever `PM-001-gateway-500-no-lugar-de-429.md` no template: causa (`status` vs `statusCode` do `@fastify/rate-limit`), agravante do `78e1d85` (mensagem de 5xx mascarada), efeito (modal de bloqueio nunca disparava), detecção (implementação do limite de 60/min em 2026-12-04), correção `b6d1a99` (15:49 -0300) e ações; verificar com `bash scripts/docs/check-postmortems.sh` (após o grupo 5) e conferindo cada hash com `git cat-file -t`
- [x] 2.4 Registrar as ações de prevenção: `errorHandler.test.ts` montando o gateway como o `server.ts` (feito, `b6d1a99`), cenário "Contrato da resposta 429" na spec (feito) e uma ação aberta para teste de contrato Pact do 429 se a change `add-integration-contract-tests` for aplicada; verificar que cada linha tem dono e status

## 3. PM-002: chave da OpenWeather exposta (agente: backend)

- [x] 3.1 Reunir os fatos: `git log -S NEXT_PUBLIC_OPENWEATHER_API_KEY` (introdução `eec62ce`, 2026-03-20; remoção `2bb1196`), `git show 10f0228 2bb1196 41be6ee 8ded6b1 0d2976d --stat`, e ler `openspec/changes/archive/2026-12-04-move-openweather-key-to-backend/{proposal,design,tasks}.md` e `...-redact-openweather-key-in-logs/`; verificar anotando hash, data e arquivo de cada fato
- [x] 3.2 Escrever `PM-002-chave-openweather-exposta.md`: causa (variável `NEXT_PUBLIC_*` no bundle estático e URLs com `appid=` no browser), impacto potencial (cota compartilhada e abuso, com "não medido" para uso por terceiros), duas ondas de correção (browser em 2026-12-04 e logs da weather-api em `0d2976d`), prevenção (guard de build no `nginx/Dockerfile` que falha com `appid=<32 hex>`, `%replace` no Logback, tiles pelo nginx, limite de 60/min); verificar com `check-postmortems.sh` e `git cat-file -t` em cada hash
- [x] 3.3 Registrar a ação de rotação da chave como `aberto` com dono "operador" até o dono confirmar a rotação na OpenWeather e no `.env` da VM; verificar que a ação aparece no índice como ação aberta
- [x] 3.4 Atualizar o índice `docs/postmortems/README.md` com PM-001 e PM-002; verificar que as contagens de ações abertas batem com as tabelas dos documentos

## 4. Linkagem (agente: backend)

- [x] 4.1 Adicionar ao `README.md` principal, na seção "Processo de engenharia", o link para `docs/postmortems/README.md` e mencionar os dois post-mortems; verificar com `grep -n 'docs/postmortems' README.md`
- [x] 4.2 Acrescentar à skill `release-versioning` o item "correção de incidente de produção: post-mortem em até 7 dias"; verificar com `grep -n postmortem .claude/skills/release-versioning/SKILL.md`

## 5. Validação automática (agente: deploy)

- [x] 5.1 Criar `scripts/docs/check-postmortems.sh` (POSIX): exige as seções do template em cada `PM-*.md`, ações com dono e status, evidência nas ações `feito` e presença no índice; verificar com os dois documentos reais (passa) e com cópias adulteradas em `/tmp` (seção removida, dono vazio, fora do índice: cada uma falha com mensagem clara)
- [x] 5.2 Adicionar o passo ao `.github/workflows/ci.yml` (job leve `docs`) e incluí-lo nas dependências do `deploy`; verificar com `actionlint` e um run de pull request verde (depende de `add-ci-cd-pipeline` mergeada)

## 6. Fechamento (agente: operador)

- [ ] 6.1 Revisar os dois post-mortems quanto a tom blameless e a qualquer dado sensível (nenhum valor de chave ou IP); verificar com `grep -nE '[0-9a-f]{32}' docs/postmortems/*.md` sem resultados
- [ ] 6.2 Confirmar a rotação da chave da OpenWeather e atualizar a ação do PM-002 para `feito`; verificar com `check-postmortems.sh` e a contagem de ações abertas no índice
- [x] 6.3 Rodar `openspec validate --all --strict`; verificar que passa

> Nota (aplicação, 2026-12-08): 5.2 fica aberta porque o `.github/workflows/ci.yml` está sendo editado por outra frente; o trecho do job `docs` foi entregue para integração manual. Em 2.4, a ação do teste de contrato do 429 ficou `aberto` e cita que o design atual de `add-integration-contract-tests` deixa o 429 fora dos pacts. `shellcheck -s sh` (imagem `koalaman/shellcheck:stable`) sem achados; o script roda em `dash`. Os testes negativos de 5.1 usaram cópias no scratchpad da sessão (seção removida, dono vazio, arquivo fora do índice, `feito` sem evidência e status inválido, contagem divergente no índice), todas com saída 1 e mensagem apontando o arquivo e o item.

## Pendências no arquivamento (2026-12-08)

As tarefas ainda abertas acima dependem do dono ou de um run real do GitHub Actions e foram consolidadas em [`docs/runbooks/pendencias-operador.md`](../../../../docs/runbooks/pendencias-operador.md).
