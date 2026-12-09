# Runbook: backup e restauração do Postgres

Backup lógico diário (`pg_dump -Fc`) de `nps_db` e `weather_db` no bucket privado `portfolio-pg-backups` (OCI Object Storage). Complementa o backup semanal do boot volume (`infra/terraform/backup.tf`), que restaura a VM inteira e perde até 7 dias.

**Restaurar em produção é sempre ação humana.** Nada aqui é automático.

## Onde estão os dumps

| Prefixo | Conteúdo | Retenção |
|---|---|---|
| `daily/AAAA-MM-DD/` | `nps_db.dump`, `weather_db.dump`, `manifest.txt` (contagens no momento do backup) | 7 dias (pode haver 1 a mais por algumas horas) |
| `weekly/AAAA-Wss/` | idem, gravado aos domingos (UTC) | 28 dias |

RPO: 24 h. Timer `portfolio-pg-backup.timer` às 04:30 UTC (`Persistent=true`). A VM só tem permissão de criar/ler/listar objetos; a expiração é feita pelo serviço (lifecycle). Consequência: reexecutar o backup manualmente no mesmo dia, com dump diferente, é negado (sem `OBJECT_OVERWRITE`); o script falha alto. Nesse caso use `BACKUP_DATE` de outro dia só em teste, nunca em produção.

## Ativação na VM (operador, uma vez)

Pré-requisito: `terraform apply` da change revisado e aprovado pelo dono (bucket, dynamic group e policies).

```bash
ssh portfolio-oci
cd /portfolio && git pull

# 1. rclone: binário oficial, versão fixada, checksum conferido (use a versão e o SHA256 da página de releases)
RCLONE_VERSION=v1.76.0   # instalada em 2026-12-08; para atualizar, troque a versão e confira o hash
curl -fsSLO "https://downloads.rclone.org/${RCLONE_VERSION}/rclone-${RCLONE_VERSION}-linux-amd64.zip"
curl -fsSLO "https://downloads.rclone.org/${RCLONE_VERSION}/SHA256SUMS"   # confira a assinatura/hash antes de instalar
sha256sum -c --ignore-missing SHA256SUMS
unzip -j rclone-*-linux-amd64.zip '*/rclone' && sudo install -m 0755 rclone /usr/local/bin/rclone

# 2. Configuração (sem segredo, 0600, fora do git)
sudo install -m 0600 /dev/null /etc/portfolio-backup.env
sudo tee /etc/portfolio-backup.env >/dev/null <<'ENV'
BACKUP_BUCKET=portfolio-pg-backups
BACKUP_NAMESPACE=<namespace do Object Storage: terraform console -> data.oci_objectstorage_namespace.this.namespace>
BACKUP_REGION=sa-saopaulo-1
BACKUP_COMPARTMENT_OCID=<OCID da tenancy>
ENV

# 3. Units
sudo cp scripts/backup/portfolio-pg-backup*.service scripts/backup/portfolio-pg-backup.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now portfolio-pg-backup.timer
systemctl list-timers portfolio-pg-backup.timer

# 4. Primeira execução, observando memória (VM de 1 GB)
free -m; sudo systemctl start portfolio-pg-backup.service; free -m
journalctl -u portfolio-pg-backup.service -n 30 --no-pager
```

Confirme os dois dumps em `daily/` no console do OCI.

## Teste de restauração (mensal) — FORA da VM

`scripts/backup/test-restore.sh` sobe um `postgres:15-alpine` temporário (`--memory 96m`, sem rede), restaura os dois dumps e confere contagens (contra o `manifest.txt`, tolerância de 5%) e a data da última linha. **Rode na máquina do operador ou no CI, nunca na VM de produção:** os containers permanentes somam 900 MB de limite numa VM de 1 GB, e SO, Docker e cache de página já consomem o resto. O script recusa rodar com menos de 300 MB livres.

```bash
# Máquina do operador: rclone configurado com a chave de API do operador (user_principal_auth);
# instance principal só funciona dentro da VM.
export BACKUP_REMOTE_BASE=pgbk:portfolio-pg-backups   # remoto rclone do operador
scripts/backup/test-restore.sh                        # baixa o daily/ mais recente

# Ou com dumps já baixados:
scripts/backup/test-restore.sh --dir ./daily-2026-12-08

docker ps -a --filter name=pgrestore-test             # deve vir vazio
```

Saída esperada: `OK: os dois bancos restauraram...` e código 0. Código != 0 informa o banco e a etapa (`nps_db/pg_restore`, `weather_db/contagem`...).

### Registro dos testes

| Data | Dump | Contagens (nps / weather) | Última leitura | Resultado |
|---|---|---|---|---|
| 2026-12-09 01:19 UTC | `daily/2026-12-09` (backup manual após a ativação), baixado do bucket | 21 / 1835 (manifesto 21 / 1835) | nps 2026-05-21 20:08 · weather 2026-12-08 23:00 UTC | OK, sem container residual |

## Restaurar em produção

Use quando um banco foi corrompido/apagado. Os serviços dependentes são parados para não escrever durante a troca.

1. **Escolha o dump** (`daily/` ou `weekly/`) e baixe na VM:
   ```bash
   cd /portfolio
   set -a; . /etc/portfolio-backup.env; set +a
   export RCLONE_CONFIG_PGBK_TYPE=oracleobjectstorage RCLONE_CONFIG_PGBK_PROVIDER=instance_principal_auth \
          RCLONE_CONFIG_PGBK_NAMESPACE=$BACKUP_NAMESPACE RCLONE_CONFIG_PGBK_COMPARTMENT=$BACKUP_COMPARTMENT_OCID \
          RCLONE_CONFIG_PGBK_REGION=$BACKUP_REGION
   sudo install -d -m 0700 /var/backups/portfolio/restore
   sudo -E rclone copy pgbk:$BACKUP_BUCKET/daily/AAAA-MM-DD /var/backups/portfolio/restore
   ```
2. **Pare os dependentes** (nunca `down -v`):
   ```bash
   sudo docker compose stop nps-api weather-api
   ```
3. **Reversão prévia:** gere um dump do estado atual do banco que vai ser substituído.
   ```bash
   sudo docker compose exec -T postgres pg_dump -U nps_user -Fc weather_db > /var/backups/portfolio/restore/pre-restore-weather_db.dump
   ```
4. **Recrie o banco e restaure** (exemplo `weather_db`; para `nps_db` troque o nome; use `-d postgres` para conectar fora do alvo):
   ```bash
   sudo docker compose exec -T postgres psql -U nps_user -d postgres -c 'DROP DATABASE weather_db'
   sudo docker compose exec -T postgres psql -U nps_user -d postgres -c 'CREATE DATABASE weather_db'
   sudo docker compose exec -T postgres pg_restore -U nps_user -d weather_db --exit-on-error < /var/backups/portfolio/restore/weather_db.dump
   ```
5. **Verifique** contagens e última leitura contra o `manifest.txt`:
   ```bash
   sudo docker compose exec -T postgres psql -U nps_user -d weather_db -c 'SELECT count(*), max(timestamp) FROM weather_data'
   sudo docker compose exec -T postgres psql -U nps_user -d nps_db -c 'SELECT count(*) FROM "NpsResponse"'
   ```
6. **Suba os serviços** e confira saúde: `sudo docker compose up -d nps-api weather-api && sudo docker compose ps` e `docker compose logs --tail 50 weather-api nps-api`. Teste um endpoint pelo site.
7. **Reversão** (se algo ficou errado): repita o passo 4 com `pre-restore-<db>.dump`.
8. **Limpeza:** `sudo rm -rf /var/backups/portfolio/restore`.

Perda do volume inteiro / VM: restaure o boot volume (backup semanal) ou recrie a VM e aplique este procedimento para os dois bancos.

## Alerta

O alarme `portfolio-backup-postgres-ausente` (`monitoring.tf`) envia e-mail ao tópico `portfolio-alerts` quando um backup diário falta: `PutRequests[1h]...absent()` com `pending_duration = PT24H`, o máximo que a OCI aceita. Como os PUTs caem sempre no balde das 04:00 UTC, a ausência entre dois backups normais dura ~23 h e o alarme dispara ~25 h depois do último backup. Se a VM esteve desligada às 04:30 e o backup rodou atrasado (depois das 05:00), o alarme pode disparar mesmo com o backup no bucket: confira `rclone lsl` e o journal antes de agir. Ao receber: `systemctl status portfolio-pg-backup.timer`, `journalctl -u portfolio-pg-backup.service`, e se a VM está no ar. Falha do serviço também é registrada no journal pela unit `portfolio-pg-backup-failed.service`.
