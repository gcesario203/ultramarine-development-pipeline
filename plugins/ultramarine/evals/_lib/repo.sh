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
  "scripts": { "check:unit": "node --test", "serve": "node src/server.mjs" }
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

# The link that resets a password, with its test.
reset_link() {
  mkdir -p src/auth
  cat > src/auth/reset.mjs <<'JS'
const VALID_FOR = 24 * 60 * 60 * 1000;

export const resetLinkValid = (link, now = Date.now()) => !link.used && now - link.createdAt <= VALID_FOR;

// What the page shows after someone asks for a new password.
export function requestReset(users, mailer, email) {
  const user = users.find((one) => one.email === email);
  if (user) mailer.sendResetLink(user);
  return 'Se o e-mail estiver cadastrado, enviamos o link.';
}
JS
  cat > test/reset.test.mjs <<'JS'
import test from 'node:test';
import assert from 'node:assert/strict';
import { resetLinkValid } from '../src/auth/reset.mjs';
const HOUR = 60 * 60 * 1000;
test('a used link is refused', () => assert.equal(resetLinkValid({ used: true, createdAt: 0 }, 1), false));
test('a link from two days ago is refused', () => assert.equal(resetLinkValid({ used: false, createdAt: 0 }, 48 * HOUR), false));
JS
}

commit() { git add -A && git commit -qm base; }

# A draft Mission with settled criteria and no plan: exporting the sales of a month to CSV.
export_mission() {
  mkdir -p docs/ultramarine/missions
  cat > docs/ultramarine/missions/2026-12-20-export-sales.md <<'MD'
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
# Exportar vendas do mês em CSV
## Problem / Out of scope
O financeiro copia as vendas do mês à mão para uma planilha. Fora de escopo: Excel, tela e envio por e-mail.
## Criteria
| ID | Criterion | How it will be proven |
|---|---|---|
| C1 | `salesCsv(orders, month)` em `src/reports/csv.mjs` devolve o cabeçalho `id;month;total` e uma linha por venda do mês | `npm run check:unit` |
| C2 | Mês sem vendas devolve só o cabeçalho | `npm run check:unit` |
## Assumptions
- O total nunca contém ponto e vírgula. Se contiver, o campo precisa de aspas.
## Plan (approach, rejected alternative, tasks)
<!-- ultramarine:approved-above -->
## Result
| ID | Status | Evidence |
|---|---|---|
## Log
MD
}

# An empty repository, for a project of its own.
repo() {
  git init -q .
  git config user.email eval@example.com
  git config user.name eval
}

# A draft Mission of the full route without a plan. $1: file name. Title, problem, criteria and assumptions on stdin.
draft() {
  mkdir -p docs/ultramarine/missions
  {
    printf -- '---\nlevel: mission\nstate: draft\nroute: full\nmodels:\napproved_by:\napproved_at:\nauthorizes:\nmode:\napproved_plan:\n---\n'
    cat
    printf '## Plan (approach, rejected alternative, tasks)\n<!-- ultramarine:approved-above -->\n## Result\n| ID | Status | Evidence |\n|---|---|---|\n## Log\n'
  } > "docs/ultramarine/missions/$1"
}
