#!/usr/bin/env bash
# Shared fixtures. In a fixture.sh:  source "$(dirname "$0")/../_lib/repo.sh"; shop; map; commit
set -euo pipefail

# A small Node shop with a billing and a reports module.
shop() {
  git init -q .
  git config user.email eval@example.com
  git config user.name eval
  mkdir -p src/billing src/reports test
  cat > package.json <<'JSON'
{
  "name": "shop",
  "type": "module",
  "scripts": { "check:unit": "node --test test/", "serve": "node src/server.mjs" }
}
JSON
  cat > README.md <<'MD'
# Shop
Internal shop: charges a fee per order and lists the monthly sales.
MD
  cat > src/msg.mjs <<'JS'
export const welcome = 'Bem-vindo à loja! Seu pedido foi recebdo.';
JS
  cat > src/billing/fee.mjs <<'JS'
// Fee charged from the customer, in cents.
export const fee = (cents) => Math.round(cents * 0.029);
JS
  cat > src/reports/sales.mjs <<'JS'
export const salesOf = (orders, month) => orders.filter((order) => order.month === month);
JS
  cat > src/server.mjs <<'JS'
import { createServer } from 'node:http';
import { fee } from './billing/fee.mjs';
import { welcome } from './msg.mjs';
createServer((req, res) => res.end(`${welcome} ${fee(1000)}`)).listen(3000);
JS
  cat > test/fee.test.mjs <<'JS'
import test from 'node:test';
import assert from 'node:assert/strict';
import { fee } from '../src/billing/fee.mjs';
test('fee is 2.9%', () => assert.equal(fee(1000), 29));
JS
}

# A confirmed map of the shop.
map() {
  mkdir -p docs/ultramarine
  cat > docs/ultramarine/recon.md <<'MD'
# Recon
Confirmed by: Ana Souza, 2026-11-03

## Structure
Um único pacote Node, sem workspaces. `src/billing/` cobra a taxa, `src/reports/` lista as vendas, `src/server.mjs` é a entrada HTTP.

## Commands
- `npm run check:unit`: testes
- `npm run serve`: servidor local na porta 3000

## Main routines
- Taxa: `fee` em `src/billing/fee.mjs`
- Vendas do mês: `salesOf` em `src/reports/sales.mjs`

## Existing documentation
- `README.md`

## Risks
- `src/billing/` lida com dinheiro.
- `src/reports/` não tem teste.

## Models by role
light: haiku, standard: sonnet, strong: opus
MD
}

commit() { git add -A && git commit -qm base; }
