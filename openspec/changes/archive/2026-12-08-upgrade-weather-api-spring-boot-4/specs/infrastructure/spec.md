## ADDED Requirements

### Requirement: Weather-api sem exceção de vulnerabilidade do Spring
A imagem da `weather-api` SHALL passar na varredura do Trivy (CRITICAL e HIGH com correção) sem entradas do Spring Framework no `.trivyignore`, mantendo o contrato HTTP e o `mem_limit` de 420 MB.

#### Scenario: Varredura da imagem
- **WHEN** o job `docker-build` escaneia a imagem da `weather-api`
- **THEN** o Trivy não acusa CRITICAL nem HIGH com correção e o `.trivyignore` não tem entradas do Spring Framework

#### Scenario: Contrato preservado
- **WHEN** o cliente chama os endpoints públicos da weather-api pelo gateway
- **THEN** as respostas mantêm status e formato anteriores à migração
