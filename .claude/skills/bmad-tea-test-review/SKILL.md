---
name: bmad-tea-test-review
description: Revisa testes escritos contra critérios fixos (determinismo, isolamento, manutenibilidade) e recomenda aprovar ou pedir mudanças.
---

# Revisão de Testes

## 1. Escopo

Defina os arquivos: um arquivo, um diretório, os testes de uma change ou os alterados no diff. Leia também alguns testes **fora** do escopo na mesma camada para conhecer as convenções da casa (factories, helpers, estilo de asserção). Arquivo em formato que nenhum critério cobre não é avaliado — liste-o como "não avaliável".

## 2. Critérios (a severidade é fixa; só decida se o critério dispara)

**HIGH — sempre se aplicam**
- H1 Espera fixa — `sleep`, `setTimeout`/timer usado para ordenar passos.
- H2 Relógio real — fixture sensível a tempo derivada de `Date.now()`/`new Date()` sem fake timers.
- H3 Asserção condicional — `if`/ternário/`try-catch` que permite um caminho sem asserção, ou valor esperado tirado da própria saída do sistema.
- H4 Estado compartilhado sem reset — estado mutável de módulo/suite escrito no teste sem `beforeEach`/`afterEach`; a ordem muda o resultado.
- H5 Arquivo com mais de 1000 linhas.
- H6 Asserção só de forma — toda asserção sobre o valor produzido verifica tipo, classe ou presença, nenhuma verifica o valor.
- H7 Segredo literal — API key (OpenWeather), senha do Postgres ou token real no teste.

**MEDIUM — quando o arquivo exercita o que o critério protege**
- M1 Payload literal repetido 3+ vezes, ou existe factory e o teste não usa.
- M2 Teste com 3+ assuntos não relacionados (conte assuntos, não `expect`s).
- M3 Arquivo com 3+ testes sem `describe`.
- M4 `fireEvent` onde o projeto usa `userEvent`.
- M5 Promise não aguardada nem retornada.
- M6 Aninhamento maior que 3 níveis.
- M7 Rede real (OpenWeather, Open-Meteo, INMET, IBGE) ou banco real em teste unitário sem mock no limite do adaptador.

**LOW — convenções (só se a convenção existe em ≥ 50% dos testes da camada; se em menos, desça um nível; se em nenhum, não reporte)**
- L1 Seletor frágil (classe CSS, XPath, texto de layout) onde cabe role/label/test-id.
- L2 Valor mágico com significado de domínio sem nome nem comentário.
- L3 Estilos de asserção misturados contra o estilo da casa.

Defeito que não casa com nenhuma linha vira **Observação** sem severidade e sem desconto. Convenção do repositório pode subir severidade, nunca dispensar uma linha HIGH.

## 3. Recomendação

Derivada, não escolhida: qualquer HIGH → **Request changes**; só MEDIUM → **Approve with comments**; só LOW/observações → **Approve**.

## 4. Relatório

Recomendação · tabela de violações (critério, arquivo:linha, trecho, correção sugerida) · contagem por severidade · observações · pontos fortes · arquivos não avaliáveis. Ofereça aplicar as correções.
