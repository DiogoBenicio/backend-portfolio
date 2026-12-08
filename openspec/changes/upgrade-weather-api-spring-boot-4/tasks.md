## 1. Migração (agente: backend)

- [ ] 1.1 Subir o parent para a Spring Boot 4.0.x mais nova e springdoc compatível; remover overrides cobertos; verificar com `mvn verify` em container verde
- [ ] 1.2 Ajustar código e testes às mudanças de API sem mudar respostas HTTP; verificar com os testes de controller e ITs verdes
- [ ] 1.3 Medir memória do container com `docker stats` após aquecimento; verificar uso abaixo de 420 MB

## 2. Segurança (agente: deploy)

- [ ] 2.1 Remover do `.trivyignore` as entradas CVE-2026-47884, CVE-2026-47890 e CVE-2026-47892; verificar com Trivy (`--ignore-unfixed --severity CRITICAL,HIGH --exit-code 1`) saindo 0 na imagem da weather-api e `scripts/ci/check-trivyignore.sh` OK

## 3. Revisão (agente: reviewer)

- [ ] 3.1 Revisar o diff e rodar `openspec validate --all --strict`; verificar sem achados bloqueantes
