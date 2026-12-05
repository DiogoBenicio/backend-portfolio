---
name: security-checklist
description: Checklist de segurança para revisar diffs — superfície, rate limit/IP, CORS, entrada, erros, segredos, CSP/TLS, OCI.
---

# Checklist de segurança

Achado só conta com **cenário de exploração concreto**; sem ele é "suspeita". Formato: `severidade · arquivo:linha · cenário · correção`.

## Superfície

- Só o nginx publica portas. Serviço novo com `ports:` no compose (fora `127.0.0.1`) = alto.
- Toda rota pública passa pelo gateway; nada de `location` no nginx apontando direto para weather-api/nps-api.
- Rotas sensíveis sem auth hoje (conhecidas): `DELETE /api/nps/responses/:id`, `POST /api/weather/populate` e `/refresh`. Não amplie esse conjunto; mudança aqui exige change do OpenSpec.

## Rate limit e IP

- `trustProxy: 1` e chave por `request.ip`. Aumentar a confiança em proxies permite falsificar `X-Forwarded-For` e burlar o limite.
- Rota nova cara (chamada externa, consulta longa) entra no limite de 300/min.

## CORS

- Gateway: `CORS_ORIGINS` explícito, sem `*` com `credentials: true`. nps-api aceita só o gateway.

## Entrada

- weather: `city` com `@Pattern`/`@Size`; janelas de data limitadas (sensors ≤ 7 dias, populate sem futuro).
- nps: JSON Schema com `maxLength` em todo string, `limit ≤ 100`, `offset ≤ 100000`.
- gateway: regex sobre conteúdo externo (INMET) com quantificadores limitados (sem ReDoS).
- Nada de SQL montado com string, `eval`/`new Function` ou shell com input.

## Erros e logs

- Nunca stack, SQL, HTML de upstream ou mensagem do Prisma na resposta (gateway sanitiza 5xx não JSON).
- Logs sem segredos e sem corpo de requisição com dado pessoal (nome/comentário do NPS).

## Segredos

- Nenhum segredo literal em código, doc, spec, teste ou Terraform; só nomes de variáveis. `.env`, `terraform.tfvars`, `*.tfstate` e `~/.oci` fora do git.
- `NEXT_PUBLIC_*` é público: nunca segredo. A chave da OpenWeather fica só na weather-api e no nginx (tiles `/tiles/owm/*`, injetada em runtime via envsubst); o build do nginx falha se `out/` contiver `appid=`.
- Nenhuma URL de upstream com `appid` em log: weather-api relança erro do provedor sem a URI; location de tiles com `error_log ... crit`.
- Default de senha em `application.yml` (`POSTGRES_PASSWORD:...`) não pode ser usado em prod.

## Headers, TLS e infra

- CSP sem novos `'unsafe-*'`; domínio externo novo justificado. HSTS e `server_tokens off` no prod.
- Security list da OCI: só 22/80/443; 22 idealmente restrita. Portas de banco/APIs nunca abertas.
- `npm audit` / dependências sem alta/crítica nova.
- Nunca rotacionar credencial nem reescrever histórico git por conta própria; recomende e deixe o usuário decidir.
