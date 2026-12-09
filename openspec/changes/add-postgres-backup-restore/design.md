## Context

Um Postgres 15 compartilhado (`postgres:15-alpine`, `mem_limit: 256m`, usuário `nps_user`) hospeda `nps_db` (Prisma) e `weather_db` (JPA), com dados no volume `postgres-data`. Em `infra/terraform/backup.tf` já existe backup semanal do boot volume (até 4 cópias, dentro do free tier), e `monitoring.tf` tem o tópico `portfolio-alerts` com assinatura de e-mail. A VM é E2.1.Micro (1 GB, limites somando 900 MB) e continua sendo o alvo; não há migração planejada. O boot volume restaura a VM toda e perde até 7 dias; precisamos de granularidade diária e restauração por banco.

## Goals / Non-Goals

**Goals:** RPO de 24 h; restauração por banco provada por um teste automatizado; retenção limitada e custo zero; aviso quando o backup falha; nenhuma credencial de longa duração.
**Non-Goals:** PITR, réplica, criptografia do lado do cliente, automação do restore em produção.

## Decisions

### D1. systemd timer no host, `pg_dump` por `docker compose exec`
`portfolio-pg-backup.timer` dispara `portfolio-pg-backup.service` (`Type=oneshot`) todo dia às 04:30 UTC (01:30 BRT, depois do boot-backup de domingo às 03:00 UTC e longe do horário de uso), com `Persistent=true` para recuperar execução perdida. O script faz `docker compose -f /portfolio/docker-compose.yml exec -T postgres pg_dump -U nps_user -Fc <db>` redirecionando para um arquivo em `/var/backups/portfolio/`, para os dois bancos. Alternativas descartadas: cron (sem `Persistent`, sem journal estruturado, sem `OnFailure=`) e container de backup permanente com agendador (consumiria memória fixa que não temos). `-Fc` dá compressão e `pg_restore` seletivo. Cada dump é consistente (snapshot transacional por banco). Roles globais não entram: `nps_user` nasce da variável de ambiente da imagem.

### D2. Bucket privado com lifecycle por prefixo
Bucket `portfolio-pg-backups` (`NoPublicAccess`, sem versionamento, criptografia padrão da Oracle em repouso), com `prevent_destroy`. O script grava em `daily/AAAA-MM-DD/<db>.dump` todo dia e, aos domingos, também em `weekly/AAAA-Wss/<db>.dump`. A lifecycle policy apaga objetos de `daily/` com mais de 7 dias e de `weekly/` com mais de 28 dias, o que dá 7 diários e 4 semanais (a regra por idade pode manter um objeto a mais por algumas horas; o requisito fala em "no máximo 8 e 5"). Alternativa descartada: a própria VM apagar o que expirou (exigiria permissão de delete na VM e falharia em silêncio se a timer parar).

### D3. rclone com instance principal; sem `oci` CLI e sem chave S3
Três opções avaliadas:
1. `oci` CLI: roda com instance principal, mas é Python (instalação de centenas de MB num disco e numa RAM apertados) e tem comportamento próprio de retry e multipart.
2. rclone pelo endpoint S3-compatível: binário único, mas exige Customer Secret Key (par de chaves de longa duração em arquivo na VM, o oposto de "escopo mínimo fora do git" sem rotação).
3. **rclone com o backend nativo `oracleobjectstorage` e `provider = instance_principal_auth`** (escolhida): binário estático amd64, sem Python, sem segredo em disco. A configuração vai por variáveis de ambiente do unit (`RCLONE_CONFIG_*`) lidas de `/etc/portfolio-backup.env` (fora do git; só `BACKUP_BUCKET`, `BACKUP_NAMESPACE`, `BACKUP_REGION` e `BACKUP_COMPARTMENT_OCID`, nenhum segredo).
Consequência: precisa de dynamic group e policy no Terraform. Fallback documentado se o instance principal falhar na prática: opção 2 com chave de usuário dedicado, arquivo `0600` e rotação semestral.

### D4. Permissão mínima, sem delete na VM
Dynamic group `portfolio-vm` (regra por compartimento da instância) e uma policy que permite `OBJECT_CREATE`, `OBJECT_READ` e `OBJECT_INSPECT` só no bucket `portfolio-pg-backups`. A VM não pode apagar nem sobrescrever o histórico fora do prefixo do dia: um comprometimento da VM não destrói os backups; a expiração é feita pelo serviço (D2). Uma policy de serviço permite ao Object Storage da região executar o lifecycle. Dynamic group é recurso do tenancy: o `plan` precisa de revisão cuidadosa e `apply` só com pedido explícito.

### D5. Alarme de "backup do dia não chegou"
Um alarme por falha dentro do script não detecta VM fora do ar, timer parado ou rclone quebrado. Escolha: alarme de **ausência** em métrica do Object Storage (`oci_objectstorage`, `PutRequests` ou `ObjectCount` do bucket), enviando ao tópico `portfolio-alerts` existente, com janela de 26 h. Cobre qualquer causa de falha sem exigir nenhuma ferramenta na VM. Complemento: `OnFailure=` do unit grava no journal e o script sai com código diferente de zero (visível em `systemctl status`). Alternativas descartadas: publicar no tópico a partir do script (exige `oci` CLI ou assinatura de requisição própria) e serviço externo de heartbeat (terceiro e segredo). Risco: a MQL do alarme precisa ser validada na prática (janela de 26 h e métrica certa); isso é uma tarefa de spike e uma questão em aberto.

### D6. Teste de restauração em container temporário, fora da VM de produção
`scripts/backup/test-restore.sh` roda na máquina do operador ou no CI (não na VM: ver impacto de memória). Baixa o dump mais recente de `daily/` por rclone (ou usa `--dir`), sobe `postgres:15-alpine` sem rede (`--network none`) e com `--memory 96m` (`shared_buffers=16MB`, `max_connections=5`), cria os bancos, roda `pg_restore`, executa consultas de sanidade (contagem de linhas das tabelas de NPS e de leituras de clima, `max(timestamp)` da última leitura, comparação com o `manifest.txt` gravado pelo backup com as contagens do momento do dump, tolerância de 5%; assim não precisa de acesso ao banco vivo) e remove o container e os arquivos temporários. Sai com código diferente de zero se qualquer verificação falhar. Alternativa descartada: restaurar sobre o banco vivo ou num segundo banco no mesmo servidor, que disputaria os 256 MB e arriscaria dados reais.

### D7. Sem criptografia do lado do cliente (por enquanto)
Os dados são feedbacks de NPS e leituras de clima; o bucket é privado, sem acesso público e com criptografia em repouso. `rclone crypt` exigiria guardar e rotacionar uma chave, o que reintroduz o segredo que D3 eliminou. Revisar se algum dado pessoal sensível passar a ser armazenado.

## Impacto de memória na VM

Nenhum container permanente novo. Total dos limites permanentes: **900 MB** (postgres 256, weather-api 420, nps-api 128, gateway-api 96), inalterado. Esses 900 MB são só os limites dos containers: a VM de 1 GB ainda precisa de SO, dockerd/containerd, cache de página e swap, então **não há margem** para um container extra de 96 MB. Somar 900 + 96 = 996 MB "abaixo de 1 GB" ignora tudo isso e foi descartado. Consumos transitórios:
- `pg_dump` roda dentro do container `postgres` existente, sob o limite de 256 MB (bancos pequenos).
- `rclone` no host: processo curto de poucas dezenas de MB, às 04:30 UTC; o unit limita com `MemoryMax=150M`, `Nice=19` e `IOSchedulingClass=idle`. Medir `free -m` antes e durante a primeira execução (tarefa 5.2).
- **Teste de restauração: roda FORA da VM de produção** (máquina do operador ou CI). O container temporário (96 MB) nunca disputa memória com a produção, e o script recusa rodar com menos de 300 MB disponíveis (`FORCE=1` ignora, por conta do operador). Mensal, sob demanda. Fora da VM não há instance principal: o operador usa um remoto rclone com a própria chave de API (`user_principal_auth`) ou baixa os dumps pelo console e usa `--dir`.

### Notas de implementação
- Sem `OBJECT_OVERWRITE` na policy (D4), reexecutar o backup no mesmo dia com dump diferente falha de forma explícita; é o comportamento desejado em produção.
- O dynamic group usa o OCID da instância (mais estreito que a regra por compartimento). Tenancy com Identity Domains pode exigir o domínio Default: conferir no plan/apply.
- `PT26H` em `pending_duration` e a MQL `PutRequests[1h]{resourceDisplayName=...}.absent()` ainda NÃO foram validadas pela API do OCI (`terraform plan` não as valida); resolver no spike 3.1. Se o máximo de pending for 24 h, trocar por janela maior na métrica.

## Risks / Trade-offs

- [Instance principal do rclone não funciona como esperado] → spike na tarefa 3.1 antes de qualquer `apply`; fallback da opção 2 documentado.
- [Plan do Terraform tocar recurso existente] → só `plan` revisado por humano; o novo arquivo só adiciona recursos; `prevent_destroy` no bucket.
- [Backup lento ou grande derruba a VM de 1 GB] → dumps pequenos, `nice`/`ionice` no unit, janela de baixo uso.
- [Retenção por idade mantém uma cópia a mais] → aceito e escrito na spec.
- [Backup nunca restaurado] → teste de restauração e tarefa de operador que registra o resultado.

## Open Questions

- ~~A métrica e a janela de 26 h do alarme de ausência funcionam no OCI Monitoring?~~ Resolvida no spike: a métrica funciona e a janela ficou em 24 h (ver "Resultado do spike").
- ~~O instance principal exige policy extra?~~ Resolvida no spike: não exige.
- Qual o prazo aceitável do RPO: 24 h basta? Se não, o passo seguinte é WAL archiving, fora desta change.

## Resultado do spike (3.1, 2026-12-08)

- **Instance principal:** com o dynamic group e a policy deste change, o rclone v1.76.0 na VM lista, envia e lê objetos do bucket. `deletefile` é **negado**, como a policy mínima pretende. Não foi preciso policy extra de namespace ou `read buckets`.
- **Alarme:** a OCI rejeita `pending_duration = PT26H` (400, faixa aceita de PT1M a PT24H). A MQL `PutRequests[1h]{resourceDisplayName = ...}.absent()` foi aceita. O alarme ficou com `PT24H`. Com o timer sem atraso aleatório, o intervalo sem PUT entre dois backups normais é de ~23 h, então o alarme dispara quando um backup diário falta, ~25 h depois do último. **Limitação:** a folga é de ~1 h. Se a VM estiver desligada às 04:30 e o `Persistent=true` rodar o backup atrasado depois das 05:00, a ausência pode passar de 24 h e gerar um alarme falso, mesmo com o backup chegando. É aceitável: o e-mail, nesse caso, também sinaliza que a VM ficou fora do ar. A spec foi ajustada para "mais de 24 horas".
- **RPO:** 24 h segue aceito. WAL archiving continua fora de escopo.
