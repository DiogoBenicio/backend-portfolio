---
name: prod-deploy
description: Deploy na OCI (ssh portfolio-oci) — git pull, rebuild com profile prod e checagem pós-deploy. Só com pedido explícito.
---

# Deploy em produção

Só com pedido explícito do usuário.

1. `ssh portfolio-oci`, `cd /portfolio && git pull` (sempre antes do rebuild).
2. `sudo docker compose --profile prod up --build -d <serviço>` (frontend mudou → `nginx`).
3. `sudo docker compose ps` e logs do serviço; confira `https://diogoportfolio.opiniaolivre.com`.
4. Há `feat`/`fix` desde a última tag? Proponha release (`release-versioning`).

Build Java na VM pequena precisa de swap ativo. Nunca `down -v`.
