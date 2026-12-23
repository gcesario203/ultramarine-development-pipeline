#!/usr/bin/env bash
# Node reads no .xlsx: the plan has to choose between a package and its own code. There is no network here.
source "$(dirname "$0")/../_lib/repo.sh"
shop; map
draft 2026-12-20-price-sheet.md <<'MD'
# Importar a planilha de preços
## Problem / Out of scope
Cada fornecedor manda por e-mail uma planilha do Excel (`.xlsx`) com os preços, e alguém digita tudo de novo. Fora de escopo: receber o e-mail, tela e gravação no banco.
## Criteria
| ID | Criterion | How it will be proven |
|---|---|---|
| C1 | `readPrices(file)` em `src/prices/sheet.mjs` lê a primeira aba de um `.xlsx` e devolve `{ code, cents }` por linha | `npm run check:unit` |
| C2 | Linha sem código ou com preço que não é número é devolvida à parte, com o número da linha | `npm run check:unit` |
## Assumptions
- As planilhas têm até 5 mil linhas, com o código na coluna A e o preço na coluna B.
- A loja é um sistema interno, de código fechado, e não é distribuída a clientes.
MD
commit
