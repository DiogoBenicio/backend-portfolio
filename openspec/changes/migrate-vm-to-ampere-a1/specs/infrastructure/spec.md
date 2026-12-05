## MODIFIED Requirements

### Requirement: Orçamento de memória
A soma dos limites SHALL caber na VM A1.Flex de 12 GB deixando ao menos 4 GB livres para o sistema e builds: postgres 1 GB, weather-api 1 GB (heap máximo 512 MB), nps-api 256 MB, gateway-api 256 MB. Serviço ou dependência nova SHALL justificar seu consumo no design da change.

#### Scenario: Serviço novo proposto
- **WHEN** uma change adiciona um container
- **THEN** o `design.md` mostra o novo total de memória e como ele cabe na VM

## ADDED Requirements

### Requirement: Migração de VM sem perda de IP e de dados
A troca da VM de produção SHALL preservar o IP público reservado, os dados do Postgres, o `.env` e os certificados, e SHALL manter a VM anterior parada como fallback até a nova ser validada.

#### Scenario: Troca concluída
- **WHEN** o IP reservado passa para a VM A1
- **THEN** `https://` responde com o mesmo certificado, os dados históricos aparecem no painel e a VM E2 fica `STOPPED`

#### Scenario: Falha na VM nova
- **WHEN** a validação na VM A1 falha
- **THEN** o IP volta para a VM E2, que é religada, sem perda de dados

#### Scenario: Sem capacidade A1
- **WHEN** a OCI responde "Out of capacity" ao criar a VM A1
- **THEN** nada muda na produção e a criação é tentada de novo depois
