## Context

Limite da conta: `standard-a1-core-count = 2`, `standard-a1-memory-count = 12` em AD-1. IP 163.176.180.186 reservado. Terraform já gerencia VM, rede e (após `oci-free-tier-guardrails`) o IP reservado e backup do boot.

## Goals / Non-Goals

**Goals:** mais CPU/memória sem custo; mesma URL, certificado e dados; caminho de volta.
**Non-Goals:** mudar a arquitetura dos containers; backend remoto do state; fechar SSH.

## Decisions

- **Criar ao lado, não redimensionar**: E2 → A1 muda a arquitetura (x86 → ARM); não há resize. Nova `oci_core_instance.portfolio_a1` sem IP efêmero (`assign_public_ip = false`) e com IP reservado reatribuído no corte.
- **Build na VM** (`docker compose up --build`): imagens base oficiais têm arm64; sem registry nem buildx cross.
- **Dados por `pg_dump -Fc`** da VM antiga → `scp` → `pg_restore` na nova, com a stack antiga em manutenção (nginx parado) durante o dump para não perder escrita do NPS.
- **Corte pelo IP reservado**: `oci network public-ip update --private-ip-id <novo>` (ou mudança no Terraform). Downtime esperado: minutos.
- **Certificados**: copiar o volume do certbot (`/etc/letsencrypt`) em tar; renovação continua via webroot.
- **Fallback**: E2 parada (não terminada) por 7 dias; volta = reatribuir IP + `instance action START`.
- **Memória**: limites revistos no compose (ver requisito); SerialGC pode virar G1 com heap 512 MB.

## Risks / Trade-offs

- [Out of capacity em sa-saopaulo-1] → tentar em horários diferentes; nada muda na produção até criar.
- [Imagem/dependência sem arm64] → verificar cada Dockerfile antes do corte (`docker buildx imagetools inspect`).
- [Escrita durante o dump] → modo manutenção durante dump/restore.
- [Limites de free tier] → E2 parada + A1 continuam Always Free; boot da A1 (50 GB) + E2 (100 GB) = 150 GB ≤ 200 GB.

## Verificação arm64 (tarefa 1.2)

`docker manifest inspect` em 2026-12-04. Todas as imagens têm `linux/arm64`; nenhuma troca necessária.

| Imagem | Usada em | arm64 |
|---|---|---|
| `node:20-alpine` | frontend, gateway-api, nps-api, nginx (stage de build) | sim |
| `nginx:1.27-alpine` | nginx | sim |
| `postgres:15-alpine` / `postgres:15.6-alpine` | postgres / backup | sim |
| `certbot/certbot:v2.11.0` | certbot | sim |
| `curlimages/curl:8.7.1` | compose | sim |
| `maven:3.9-eclipse-temurin-21-alpine` | weather-api (build) | sim |
| `eclipse-temurin:21-jre-alpine` | weather-api (runtime) | sim |

Dependências nativas:
- Nenhum `--platform` fixo em Dockerfiles ou compose.
- Prisma (`nps-api/prisma/schema.prisma`): `binaryTargets = ["native", "linux-musl-openssl-3.0.x"]`. O `native` resolve para `linux-musl-arm64-openssl-3.0.x` quando `prisma generate` roda no build na A1 (o alvo explícito é o x64 e fica inerte). Sem troca; atenção: o build deve ocorrer na própria VM (já é a decisão), nunca copiar imagem/`.prisma` gerado em x86. Opcional: adicionar `linux-musl-arm64-openssl-3.0.x` para builds cruzados.
- Sem outros pacotes npm nativos relevantes (bcrypt, sharp etc. ausentes); `@next/swc` e `esbuild` têm binários arm64 musl via optionalDependencies.
- Java/JVM: sem código nativo; flags `-Xmx`/SerialGC valem em arm64.

## Capacidade A1 (tarefa 2.2)

Em 2026-12-04 o `apply` de 2 OCPU/12 GB falhou com `Out of host capacity` em sa-saopaulo-1 (AD único). Decisão do usuário: criar com **1 OCPU / 6 GB** (`a1_ocpus`/`a1_memory_in_gbs`) e subir para 2/12 depois por resize in-place do A1.Flex (reboot curto), quando houver capacidade. 6 GB já cobre o orçamento de memória da stack (≈ 2,5 GB de limites), com folga menor para builds.
