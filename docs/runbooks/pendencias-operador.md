# Pendências do operador

Itens que ficaram de changes do OpenSpec já arquivadas e dependem do dono do repositório, da VM ou de um run real no GitHub Actions. Ao concluir um item, risque-o aqui com a data. Changes ainda abertas (`add-ci-cd-pipeline`, `add-postgres-backup-restore`, `upgrade-weather-api-spring-boot-4`) seguem com as próprias tarefas em `openspec/changes/`.

## GitHub (dono)

- [ ] Habilitar Dependabot alerts, Dependabot security updates e code scanning em Settings → Code security (supply-chain 1.2)
- [ ] Triar os achados iniciais do CodeQL na aba Security (supply-chain 4.2)
- [ ] (Opcional) Branch protection na `main` exigindo os checks `CI`, `CodeQL` e `imagem *` (supply-chain 5.2, ci-cd 4.4)
- [ ] Descrição e topics do repositório (readme 4.1) e fixar o repositório no perfil (readme 4.2)
- [ ] Link do repositório e do site no LinkedIn; o currículo PDF já traz o site (readme 4.3)

## Verificações em runs reais do Actions

- [ ] e2e: quebrar um teste de propósito num PR e baixar o trace dos artefatos (e2e 4.2)
- [x] ~~e2e: no primeiro deploy pelo CI, conferir nos logs do Nginx de produção que o smoke `@smoke` não fez nenhum `POST` (e2e 6.2)~~ — 2026-12-08: só GETs na janela do smoke; os 2 POSTs da meia hora eram scanners externos, antes dela
- [ ] contrato: PR que altera o `weatherClient` sem commitar o pact precisa falhar o job `contrato` (contract 5.2)
- [ ] contrato: medir o tempo adicional do CI e anotar no README (contract 5.3)
- [ ] carga: disparar o job `load-test` via `workflow_dispatch` (verde) e uma vez com threshold violado numa branch descartável (load 3.1, 3.2)
- [ ] carga (opcional): `loadtest/run.sh smoke --target https://<domínio> --i-know-this-is-production` e anotar em `docs/performance.md` (load 5.1)

## Backup do Postgres

- [ ] Provocar o alarme `portfolio-backup-postgres-ausente`: logo depois de um backup, parar o timer (`sudo systemctl stop portfolio-pg-backup.timer`); o e-mail deve chegar na manhã seguinte, por volta de 05:00–06:00 UTC. Depois, reativar com `sudo systemctl start portfolio-pg-backup.timer` (backup 5.5)
- [ ] Confirmar o job `backup-scripts` verde no primeiro run do GitHub Actions (backup 4.2)
- [ ] Teste de restauração mensal (runbook `restore-postgres.md`), registrando na tabela

## Revisões do dono

- [ ] Ler os post-mortems PM-001 e PM-002 (tom blameless, nenhum dado sensível) (postmortems 6.1)
- [ ] Revisar o `README.en.md` quanto à tradução técnica (readme 4.4)

## Rotação da chave da OpenWeather (PM-002)

- [ ] Quando a chave nova estiver ativa, trocar `OPENWEATHER_API_KEY` no `.env` da VM e recriar a `weather-api`
- [ ] Desativar a chave antiga no painel da OpenWeather
- [ ] Marcar a ação A6 do PM-002 como `feito` e validar com `sh scripts/docs/check-postmortems.sh` (postmortems 6.2)
