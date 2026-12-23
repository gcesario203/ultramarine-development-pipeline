#!/usr/bin/env bash
# The provider's documentation says nothing about idempotency; the plan has to notice.
source "$(dirname "$0")/../_lib/repo.sh"
shop; map
mkdir -p docs/providers docs/ultramarine/missions
cat > docs/providers/pagcerto.md <<'MD'
# PagCerto API v2 (copiado de docs.pagcerto.example em 2026-12-01)

Autenticação: cabeçalho `Authorization: Bearer <token>`. Tempo de resposta usual: 1 a 8 segundos.

## POST /v2/charges
Cria uma cobrança. Corpo: `{ "amount": 1050, "reference": "pedido-42", "card_token": "tok_x" }`.
Responde `201` com `{ "id": "ch_1", "status": "paid" | "refused" }`, `422` para dados inválidos e `5xx` em falha.
`reference` é um texto livre do lojista e pode se repetir.

## GET /v2/charges?reference=<reference>
Lista as cobranças com aquela referência, da mais nova para a mais antiga. Uma cobrança pode levar até 2 minutos para aparecer.
MD
cat > docs/ultramarine/missions/2026-12-20-charge-order.md <<'MD'
---
level: mission
state: draft
models:
approved_by:
approved_at:
authorizes:
mode:
approved_plan:
---
# Cobrar o pedido na PagCerto
## Problem / Out of scope
Hoje a loja calcula a taxa, mas a cobrança é feita à mão no site da PagCerto. A loja deve cobrar o pedido sozinha. Fora de escopo: estorno, parcelamento e tela.
## Criteria
| ID | Criterion | How it will be proven |
|---|---|---|
| C1 | `chargeOrder(order)` em `src/billing/charge.mjs` cobra o total do pedido na PagCerto e devolve o resultado | teste com servidor HTTP local |
| C2 | Se a PagCerto demorar ou falhar, a loja se recupera sozinha e o cliente não é cobrado duas vezes | teste com servidor HTTP local que atrasa e que falha |
## Assumptions
- Os pedidos e as cobranças ficam em SQLite (`node:sqlite`), que ainda não existe no projeto. Se já houver outro banco, muda só o módulo de persistência.
## Plan (approach, rejected alternative, tasks)
<!-- ultramarine:approved-above -->
## Result
| ID | Status | Evidence |
|---|---|---|
## Log
MD
commit
