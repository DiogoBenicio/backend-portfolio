## Why

A VM atual (`VM.Standard.E2.1.Micro`, 1/8 OCPU e 1 GB) roda nginx, gateway, nps-api, weather-api e Postgres no limite da memória. O free tier da conta libera Ampere A1 com 2 OCPUs e 12 GB, sem custo e sem uso.

## What Changes

- Nova VM `VM.Standard.A1.Flex` (2 OCPU, 12 GB, Ubuntu 22.04 aarch64) criada pelo Terraform na mesma subnet, com cloud-init que instala Docker e prepara `/portfolio`.
- Migração do volume do Postgres por `pg_dump`/`pg_restore` e do `.env` e certificados Let's Encrypt por cópia.
- Troca do IP reservado 163.176.180.186 da VM antiga para a nova (DNS e certificado continuam válidos).
- VM E2 antiga fica parada como fallback por 7 dias e depois é removida do Terraform e terminada (com aprovação).
- **BREAKING (operacional)**: imagens passam a ser construídas para `linux/arm64`; o orçamento de memória dos containers é revisto para 12 GB.

## Capabilities

### New Capabilities

### Modified Capabilities
- `infrastructure`: VM de produção passa a ser A1.Flex; orçamento de memória e fluxo de deploy atualizados.

## Impact

- `infra/terraform/compute.tf` (nova instância, depois remoção da antiga), `cloud-init`.
- `docker-compose.yml`: limites de memória (weather-api heap, postgres `shared_buffers`/`max_connections`).
- Dockerfiles: verificar imagens base com variante arm64 (node, temurin/maven, nginx, postgres).
- Janela curta de indisponibilidade na troca do IP (minutos). Depende de capacidade A1 em sa-saopaulo-1.
- Depende de `oci-free-tier-guardrails` (IP reservado no Terraform, backup antes da migração).
