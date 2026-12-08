---
name: service-commands
description: Onde ficam os testes de cada serviço e os comandos de teste, lint e build (inclui o mvn via container no WSL).
---

# Comandos por serviço

| Serviço | Testes (local) | Testar | Lint/format |
|---|---|---|---|
| weather-api | JUnit 5 + Mockito, `src/test/java/...` | ver abaixo | — |
| nps-api | Vitest, `src/test/` | `npm test` · `npm run test:coverage` | `npx prettier --write "src/**/*.{ts,js}" && npx eslint src` |
| gateway-api | Jest + axios-mock-adapter, `src/__tests__/` | `npm test` | idem nps-api |
| frontend | Vitest + Testing Library, `src/__tests__/` | `npm test` | `npx prettier --write "src/**/*.{ts,tsx}" && npx next lint && npm run typecheck` |

Um arquivo só: `npx vitest run <caminho>` · `npx jest <caminho>` · `-Dtest=<Classe>` no Maven.

**weather-api no WSL:** o JDK do host está quebrado; rode o Maven em container (sem `-q`, que esconde `Tests run:`):

```bash
docker run --rm -v /backend-portfolio/weather-api:/app -v $HOME/.m2:/root/.m2 -w /app maven:3.9-eclipse-temurin-21-alpine mvn -o -B test
```

`mvn verify` (ITs com Testcontainers + verificação de pact) precisa do Docker do host:

```bash
docker run --rm -u $(id -u):$(id -g) --group-add $(stat -c %g /var/run/docker.sock) -e HOME=/tmp -v /backend-portfolio:/work -v $HOME/.m2:/tmp/.m2 -v /var/run/docker.sock:/var/run/docker.sock \
  -e TESTCONTAINERS_HOST_OVERRIDE=host.docker.internal --add-host=host.docker.internal:host-gateway \
  -w /work/weather-api maven:3.9-eclipse-temurin-21 mvn -B -ntp verify
```

nps-api: `npm run test:integration` (Testcontainers) e `npm run test:contract` (pact-js). frontend: `npm run test:contract` (gera `contracts/pacts/`).

- Lint é obrigatório antes de commit. Sem CI e sem E2E hoje.
- Frontend: nunca `npm run build` com `next dev` no ar.
- Validar em container: `docker compose up --build -d <serviço>` (nunca só restart; frontend → rebuild do `nginx`).
