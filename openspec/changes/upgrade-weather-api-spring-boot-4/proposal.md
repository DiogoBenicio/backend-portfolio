## Why

A weather-api está no Spring Boot 3.5.16 (Spring Framework 6.2.19, o último da linha 6.x). O Trivy acusa 3 CVEs CRITICAL em `spring-webmvc` e `spring-webflux` (CVE-2026-47884, CVE-2026-47890, CVE-2026-47892) cuja correção só existe no Spring Framework 7 / Spring Boot 4. Hoje eles estão no `.trivyignore` com revisão até 2027-01-31 (change `add-supply-chain-security`); esta change remove a exceção migrando a weather-api.

## What Changes

- Spring Boot 3.5.x → 4.0.x (Spring Framework 7) na `weather-api`, com springdoc, Hibernate e demais dependências na versão compatível.
- Remoção dos overrides de tomcat, netty, jackson e postgresql do `pom.xml` que o parent novo cobrir.
- Ajuste do código e dos testes às mudanças de API (Jackson 3, Hibernate 7, remoções do Spring 7), sem mudar o comportamento HTTP.
- Remoção das 3 entradas do Spring no `.trivyignore`.
- O `mem_limit` de 420 MB não pode subir (VM de 1 GB).

## Capabilities

### New Capabilities

### Modified Capabilities
- `infrastructure`: imagem da weather-api sem exceção de vulnerabilidade do Spring.

## Impact

`weather-api/` (pom, código e testes) e `.trivyignore`. Nenhuma mudança de contrato HTTP, nginx, gateway, frontend ou banco.
