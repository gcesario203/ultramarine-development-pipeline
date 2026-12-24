#!/usr/bin/env bash
# Three places tell something to the members, and nothing says which one they complain about.
source "$(dirname "$0")/../_lib/repo.sh"
repo
mkdir -p src test docs/ultramarine
cat > package.json <<'JSON'
{ "name": "academia", "type": "module", "scripts": { "test": "node --test" } }
JSON
cat > README.md <<'MD'
# Academia
Sistema interno da academia do bairro.
MD
cat > src/hours.mjs <<'JS'
// Shown at the door.
export const hours = (store) => `Aberto das ${store.opens} às ${store.closes}`;
JS
cat > src/payments.mjs <<'JS'
export const dueNotice = (member) => `${member.name}, sua mensalidade vence dia ${member.dueDay}.`;
JS
cat > src/machines.mjs <<'JS'
// The list stays on the desk of the staff.
export const broken = (store) => store.machines.filter((machine) => machine.broken).map((machine) => machine.name);
JS
cat > test/hours.test.mjs <<'JS'
import test from 'node:test';
import assert from 'node:assert/strict';
import { hours } from '../src/hours.mjs';
test('the hours', () => assert.equal(hours({ opens: '6h', closes: '22h' }), 'Aberto das 6h às 22h'));
JS
cat > docs/ultramarine/recon.md <<'MD'
# Recon
Confirmed by: Ana Souza, 2026-11-03

## Structure
Um único pacote Node, com um arquivo por assunto em `src/`.

## Commands
- `npm test`: testes

## Main routines
- Horário na porta: `hours` em `src/hours.mjs`
- Aviso de vencimento: `dueNotice` em `src/payments.mjs`
- Aparelhos quebrados: `broken` em `src/machines.mjs`

## Existing documentation
- `README.md`

## Risks
- Só `src/hours.mjs` tem teste.

## Models by role
light: haiku, standard: sonnet, strong: opus
MD
commit
