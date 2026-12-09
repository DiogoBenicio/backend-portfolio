## 1. Migração (agente: backend)

- [x] 1.1 Subir o parent para a Spring Boot 4.0.x mais nova e springdoc compatível; remover overrides cobertos; verificar com `mvn verify` em container verde
  - Evidência: Boot 4.0.10, Framework 7.0.11, springdoc 3.0.3, Hibernate 7.2.25, Tomcat 11.0.27, Netty 4.2.20, Jackson 3.1.8. `mvn clean verify` em container: 151 unitários, 25 ITs (inclui 9 do Pact e o `WeatherCityIndexIT`) e 2 ITs em America/Sao_Paulo, 0 falhas. Overrides de tomcat, netty e jackson-bom removidos. O BOM trouxe o driver postgresql 42.7.14 (< 42.7.15), então o override `postgresql.version=42.7.15` foi mantido. Starters: `webmvc` (novo nome do `web`) e `webclient` no lugar de `webflux` (autoconfigura `WebClient.Builder` e codecs).
- [x] 1.2 Ajustar código e testes às mudanças de API sem mudar respostas HTTP; verificar com os testes de controller e ITs verdes
  - Evidência: Jackson 3 rejeita primitivo ausente; `spring.jackson.deserialization.fail-on-null-for-primitives=false` mantém o comportamento do Jackson 2. O `@Bean WebClient.Builder` manual foi trocado por `WebClientCustomizer` (`WebClientConfig`, só timeouts), para os adapters usarem o builder autoconfigurado. `ProviderCodecsContextTest` monta os adapters como em produção (OpenWeather sem `wind.deg` e `dt`; Open-Meteo sem `latitude`) e falha sem a correção (com a propriedade em `true`: DecodingException; com `WebClient.builder()` manual: o transporte do teste é ignorado). `GlobalExceptionHandlerJsonContractTest` fixa o JSON de erro 400 (validação e parâmetro ausente) e 404 via MockMvc. Pacts verdes: respostas 200 inalteradas.
- [x] 1.3 Medir memória do container com `docker stats` após aquecimento; verificar uso abaixo de 420 MB
  - Evidência: 307,6 MiB / 420 MiB (73%). Condições: imagem rebuildada com `docker compose up --build -d weather-api` na máquina de desenvolvimento (WSL), `JAVA_TOOL_OPTIONS` do Dockerfile (`-Xmx128m`, SerialGC), 45 s após subir, com 3 chamadas a `/current` (401 do OpenWeather, sem API key local) e 1 a `/windfield`, `/cities` e `/history` (200), mais ~20 s de espera; `docker stats --no-stream`. Medição única, sem carga e sem baseline do Boot 3.5.

## 2. Segurança (agente: deploy)

- [x] 2.1 Remover do `.trivyignore` as entradas CVE-2026-47884, CVE-2026-47890 e CVE-2026-47892; verificar com Trivy (`--ignore-unfixed --severity CRITICAL,HIGH --exit-code 1`) saindo 0 na imagem da weather-api e `scripts/ci/check-trivyignore.sh` OK
  - Evidência: 3 entradas removidas (restam só os comentários do cabeçalho). Trivy na imagem `backend-portfolio-weather-api` rebuildada: exit 0, 0 vulnerabilidades (alpine 3.24.4 e `app/app.jar`). `check-trivyignore: OK`.

## 3. Revisão (agente: reviewer)

- [x] 3.1 Revisar o diff e rodar `openspec validate --all --strict`; verificar sem achados bloqueantes (reviewer em 2026-12-08: 1 bloqueante — WebClient.Builder manual ignorava o JsonMapper do Boot — corrigido com WebClientCustomizer e testes de contexto; deve-corrigir e sugestões aplicados)
