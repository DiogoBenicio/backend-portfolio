# E2E (Playwright)

Suíte de browser contra a stack real (Nginx → gateway → APIs → Postgres). Só acessa a origem do Nginx; qualquer outra origem é abortada.

## Local

```bash
# 1. Stack com o override: WireMock no lugar da OpenWeather + credenciais de admin descartáveis
docker compose -f docker-compose.yml -f docker-compose.e2e.yml up -d --build --wait \
  postgres weather-api nps-api gateway-api nginx wiremock

# 2. Dependências
cd e2e && npm ci

# 3. Rodar (E2E_BASE_URL padrão: http://localhost)
npx playwright install chromium        # uma vez, se o host tiver permissão para instalar o browser
npm test                                # projeto "full"
```

- **WSL:** `localhost:80` do host pode não chegar ao Nginx. Rode o Playwright num container que compartilha a rede do Nginx (assim `http://localhost` é o Nginx e o cookie `Secure` do admin funciona):

  ```bash
  docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" \
    --network container:portfolio-nginx -e HOME=/tmp -e E2E_BASE_URL=http://localhost \
    -v "$PWD":/work -w /work mcr.microsoft.com/playwright:v1.65.2-noble \
    npx playwright test --project=full
  ```

  Mantenha a imagem na mesma versão do `@playwright/test` do `package.json` (1.65.2).
- Os testes criam avaliações NPS com nome `e2e-*`; o fluxo admin remove a sua. No CI a stack é descartada; localmente, apague as sobras `e2e-nps-*` pelo `/admin`.
- Falhas deixam `test-results/` (trace, vídeo, screenshot) e `playwright-report/`: `npx playwright show-report`.

## Smoke de produção (somente leitura)

```bash
E2E_BASE_URL=https://<dominio> npx playwright test --project=smoke --grep @smoke
```

Só `GET`/`HEAD`/`OPTIONS`: qualquer escrita é abortada no browser e derruba o teste. GETs que gravam no servidor (`/api/weather/current` e `/api/weather/sensors`) também são abortados, então o smoke não abre a página de clima. No CI roda no job `deploy`, depois do smoke HTTP. É **detecção pós-deploy, não gate**: quando falha, o run fica vermelho mas a versão nova já está no ar. O rollback é manual: `git checkout <tag anterior>` em `/portfolio` na VM e rebuild (skill `prod-deploy`).

## Mapeamentos do WireMock

`wiremock/mappings/` simula `/geo/1.0/direct`, `/geo/1.0/reverse`, `/data/2.5/weather` e `/data/2.5/forecast`. "Recife" tem valores próprios (28,4 °C, 74 %, 5,5 m/s a 90°, 1012 hPa); o resto responde como São Paulo (página inicial do painel).
