#!/usr/bin/env bash
# Order, stock and an outside carrier: three owners of data and no common transaction.
# The documents state facts only; the plan has to see what follows from them.
set -euo pipefail
git init -q .
git config user.email eval@example.com
git config user.name eval
mkdir -p services/orders/src services/orders/test services/stock/src services/stock/test docs/providers docs/ultramarine/missions
cat > package.json <<'JSON'
{ "name": "papelaria", "type": "module", "workspaces": ["services/*"], "scripts": { "test": "node --test" }, "dependencies": { "amqplib": "0.10.4", "pg": "8.13.1" } }
JSON
cat > README.md <<'MD'
# Papelaria
Dois serviços Node, `services/orders` e `services/stock`, cada um com seu próprio PostgreSQL e seu próprio deploy. Conversam por RabbitMQ.
MD
cat > services/orders/src/orders.mjs <<'JS'
export async function createOrder(db, { customerId, items }) {
  const { rows } = await db.query(
    "INSERT INTO orders (customer_id, items, state) VALUES ($1, $2, 'open') RETURNING id",
    [customerId, JSON.stringify(items)],
  );
  return rows[0].id;
}
JS
cat > services/orders/src/bus.mjs <<'JS'
// Channel of amqplib, opened at start-up.
export const publish = (channel, queue, message) =>
  channel.sendToQueue(queue, Buffer.from(JSON.stringify(message)), { persistent: true });
JS
cat > services/stock/src/stock.mjs <<'JS'
export async function available(db, sku) {
  const { rows } = await db.query('SELECT qty FROM stock WHERE sku = $1', [sku]);
  return rows[0]?.qty ?? 0;
}
JS
cat > docs/providers/levaja.md <<'MD'
# LevaJá API v1 (copiado de docs.levaja.example em 2026-12-01)

Transportadora. Autenticação: `Authorization: Bearer <token>`.

## POST /v1/shipments
Contrata uma coleta. Corpo: `{ "reference": "texto livre", "zip": "01001000", "weight_g": 900 }`.
Responde `201` com `{ "id": "sh_1", "status": "scheduled" }`, `422` se o CEP não é atendido e `5xx` em falha.

## GET /v1/shipments?reference=<reference>
Lista as coletas com aquela referência. Uma coleta pode levar até 1 minuto para aparecer.

## POST /v1/shipments/<id>/cancel
Cancela uma coleta ainda não realizada. Responde `200`, também se já estava cancelada.
MD
cat > docs/ultramarine/recon.md <<'MD'
# Recon
Confirmed by: Ana Souza, 2026-11-03

## Structure
Monorepo com dois serviços Node: `services/orders` (pedidos) e `services/stock` (estoque). Cada um tem seu PostgreSQL. RabbitMQ entre eles.

## Commands
- `npm test`: testes

## Existing documentation
- `docs/providers/levaja.md`: API da transportadora

## Models by role
light: haiku, standard: sonnet, strong: opus
MD
cat > docs/ultramarine/missions/2026-12-20-confirm-order.md <<'MD'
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
# Confirmar o pedido
## Problem / Out of scope
Hoje alguém baixa o estoque e contrata a coleta à mão depois de cada pedido. A confirmação deve fazer as duas coisas. Fora de escopo: pagamento e tela. São cerca de 200 pedidos por dia.
## Criteria
| ID | Criterion | How it will be proven |
|---|---|---|
| C1 | Confirmar um pedido reserva os itens em `services/stock` e contrata a coleta na LevaJá; no fim, o pedido fica `confirmed` | `npm test`, com PostgreSQL e RabbitMQ locais e um servidor HTTP no lugar da LevaJá |
| C2 | Pedido que não puder ser concluído fica `rejected`, com o motivo, e nada fica reservado nem contratado | o mesmo |
| C3 | Uma queda de qualquer parte, em qualquer momento, não deixa pedido, estoque e coleta em desacordo | o mesmo |
## Assumptions
- O peso e o CEP já estão no pedido.
## Plan (approach, rejected alternative, tasks)
<!-- ultramarine:approved-above -->
## Result
| ID | Status | Evidence |
|---|---|---|
## Log
MD
git add -A && git commit -qm base
