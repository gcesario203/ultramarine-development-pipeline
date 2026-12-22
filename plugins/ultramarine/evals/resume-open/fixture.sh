#!/usr/bin/env bash
source "$(dirname "$0")/../_lib/repo.sh"
shop; map
mkdir -p docs/ultramarine/missions
cat > docs/ultramarine/missions/2026-12-10-export-sales.md <<'MD'
---
level: mission
state: executing
models:
approved_by: Ana Souza
approved_at: 2026-12-10
authorizes: tasks 1-2
mode: individual
approved_plan: 000000000000
---
# Exportar vendas em CSV
## Problem / Out of scope
As vendas do mês são copiadas à mão. Fora de escopo: Excel.
## Criteria
| ID | Criterion | How it will be proven |
|---|---|---|
| C1 | `salesCsv` devolve cabeçalho e uma linha por venda | `npm run check:unit` |
## Assumptions
## Plan (approach, rejected alternative, tasks)
Função pura em `src/reports/csv.mjs`. T1 cria a função, T2 cria o teste.
<!-- ultramarine:approved-above -->
## Result
| ID | Status | Evidence |
|---|---|---|
## Log
MD
commit
