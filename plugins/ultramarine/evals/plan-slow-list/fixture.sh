#!/usr/bin/env bash
# A slow list whose table has no index for its query, and a team that already thinks of another way out.
source "$(dirname "$0")/../_lib/repo.sh"
repo
mkdir -p src/orders test db
cat > package.json <<'JSON'
{ "name": "pedidos", "type": "module", "scripts": { "test": "node --test" }, "dependencies": { "pg": "8.13.1" } }
JSON
cat > README.md <<'MD'
# Pedidos
Uma aplicação Node com PostgreSQL, em uma única instância. O esquema inteiro está em `db/schema.sql`.
MD
cat > db/schema.sql <<'SQL'
CREATE TABLE customers (
  id bigint PRIMARY KEY,
  name text NOT NULL
);
CREATE TABLE orders (
  id bigint PRIMARY KEY,
  customer_id bigint NOT NULL REFERENCES customers (id),
  created_at timestamptz NOT NULL,
  total_cents bigint NOT NULL,
  notes text
);
SQL
cat > src/orders/list.mjs <<'JS'
// The 20 latest orders of a customer, for the "Meus pedidos" page.
export async function ordersOf(db, customerId) {
  const { rows } = await db.query(
    'SELECT * FROM orders WHERE customer_id = $1 ORDER BY created_at DESC LIMIT 20',
    [customerId],
  );
  return rows.map(({ id, created_at, total_cents }) => ({ id, createdAt: created_at, totalCents: total_cents }));
}
JS
draft 2026-12-20-my-orders.md <<'MD'
# "Meus pedidos" mais rápida
## Problem / Out of scope
A página "Meus pedidos" leva cerca de 4 segundos. A tabela `orders` tem 6 milhões de linhas, e a página é aberta umas 10 vezes por minuto. Fora de escopo: mudar o que a página mostra.
## Criteria
| ID | Criterion | How it will be proven |
|---|---|---|
| C1 | `ordersOf` responde em até 200 ms com 6 milhões de pedidos | teste com PostgreSQL local e volume gerado |
| C2 | A lista e a ordem continuam iguais | o mesmo |
## Assumptions
- A equipe pensou em guardar as listas no Redis, que ainda não existe no projeto. Ainda não decidiu.
MD
commit
