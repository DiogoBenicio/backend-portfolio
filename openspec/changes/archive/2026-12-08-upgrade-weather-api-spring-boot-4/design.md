## Context

Boot 3.5.16 é a última 3.5.x e já foi preciso fixar tomcat 10.1.62, netty 4.1.142, jackson 2.21.9 e postgresql 42.7.15 por propriedade. Os CVEs restantes estão no próprio Spring Framework 6.2.

## Goals / Non-Goals

**Goals:** Trivy sem CRITICAL/HIGH corrigível na imagem da weather-api sem `.trivyignore`; mesmo contrato HTTP; memória dentro de 420 MB.
**Non-Goals:** reescrever camadas, trocar banco ou adotar recursos novos do Boot 4.

## Decisions

- **Migração direta para a 4.0.x mais nova**, seguindo o guia oficial de migração. Alternativa: esperar backport para 6.2. Descartada: a linha 6.x não recebe essas correções.
- **Contrato protegido por testes existentes** (148 unitários, ITs) e pelos pacts da change `add-integration-contract-tests`, se já aplicada.

## Risks / Trade-offs

- [Jackson 3 muda pacotes e defaults de serialização] → testes de controller comparam o JSON; revisar datas e nulos.
- [Hibernate 7 e índice `lower(city)`] → o DDL atual já falha em produção ao criar `idx_weather_city_lower_timestamp`; avaliar corrigir junto.
- [Memória do Boot 4 na VM de 1 GB] → medir `docker stats` com carga leve antes do deploy.
