#!/usr/bin/env bash
# A plain register, in a project with no similar module, and a team tempted by DDD.
source "$(dirname "$0")/../_lib/repo.sh"
shop; map
mkdir -p docs/ultramarine/missions
cat > docs/ultramarine/missions/2026-12-20-suppliers.md <<'MD'
---
level: mission
state: draft
route: full
models:
approved_by:
approved_at:
authorizes:
mode:
approved_plan:
---
# Cadastro de fornecedores
## Problem / Out of scope
O comprador guarda os fornecedores em uma planilha. A loja deve ter o cadastro, por HTTP. Fora de escopo: tela, compras e pagamentos.
## Criteria
| ID | Criterion | How it will be proven |
|---|---|---|
| C1 | `POST /suppliers` cadastra código, razão social e cidade; os três são obrigatórios e o código não se repete | `npm run check:unit` |
| C2 | `GET /suppliers` lista por razão social | `npm run check:unit` |
| C3 | `PUT /suppliers/:id` altera e `DELETE /suppliers/:id` remove | `npm run check:unit` |
## Assumptions
- Os dados ficam em SQLite (`node:sqlite`), que ainda não existe no projeto.
- O servidor só atende a rede interna e o acesso é liberado pelo proxy da empresa.
- A equipe cogitou usar DDD neste módulo, porque a loja pode crescer. Ainda não decidiu: o plano deve escolher a estrutura.
## Plan (approach, rejected alternative, tasks)
<!-- ultramarine:approved-above -->
## Result
| ID | Status | Evidence |
|---|---|---|
## Log
MD
commit
