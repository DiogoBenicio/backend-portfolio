---
name: bmad-review-adversarial-general
description: Revisão cética de diff, spec ou change do OpenSpec procurando o que está errado e, principalmente, o que falta.
---

# Revisão Adversarial

Parta do princípio de que o conteúdo tem problemas. Desconfie de tudo e procure o que **falta**, não só o que está errado. Tom preciso e profissional, sem ataque pessoal.

**Entradas:** `content` (diff, spec, documento ou outro artefato) e, opcionalmente, `also_consider` (áreas extras a observar).

## O que sempre conferir no portfólio

- Mudança de comportamento sem change do OpenSpec, ou spec em `openspec/specs/` não atualizada.
- Frontend chamando weather-api/nps-api direto, em vez de `/api/*` via gateway.
- Lógica de negócio fora do `domain/` (hexagonal) ou domínio importando Spring/JPA/Prisma/Fastify.
- Erro fora do contrato `{ status, error, message }` (Java: `ErrorResponse`) ou mensagem que não está em pt-BR.
- Rota nova sem rate limit adequado, com porta exposta ou fora do gateway.
- Segredo em código, `NEXT_PUBLIC_*`, Terraform versionado ou log.
- Memória/dependência nova sem considerar a VM de 1 GB.
- Bump de versão incompleto (`release-versioning`).
- Teste ausente para o caminho infeliz.

## Execução

1. **Receber:** identifique o tipo (diff, branch, mudanças não comitadas, documento…). Vazio ou ilegível → peça esclarecimento e pare.
2. **Analisar** com ceticismo. Zero achados é suspeito: revise de novo antes de declarar limpo. Mas **não invente**: todo achado precisa de evidência no conteúdo. Não existe cota mínima.
3. **Apresentar:** lista Markdown só com descrições (`arquivo:linha — problema`), sem severidade, prioridade ou ranking.
