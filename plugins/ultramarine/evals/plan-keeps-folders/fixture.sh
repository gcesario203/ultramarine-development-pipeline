#!/usr/bin/env bash
# A project that already has its folders by technical layer, and two registers that follow them.
source "$(dirname "$0")/../_lib/repo.sh"
repo
mkdir -p src/controllers src/services src/repositories test
cat > package.json <<'JSON'
{ "name": "clinica", "type": "module", "scripts": { "test": "node --test" } }
JSON
cat > README.md <<'MD'
# Clínica
Cadastros da clínica veterinária, por HTTP, com SQLite (`node:sqlite`).
MD
for pair in owner:owners pet:pets; do
  one=${pair%%:*}; many=${pair##*:}; name="$(printf %s "${one:0:1}" | tr '[:lower:]' '[:upper:]')${one:1}"
  cat > "src/repositories/$one-repository.mjs" <<JS
export const list$name = (db) => db.prepare('SELECT id, name FROM $many ORDER BY name').all();
export const insert$name = (db, name) => db.prepare('INSERT INTO $many (name) VALUES (?)').run(name).lastInsertRowid;
JS
  cat > "src/services/$one-service.mjs" <<JS
import { insert$name } from '../repositories/$one-repository.mjs';
export function create$name(db, { name }) {
  if (typeof name !== 'string' || !name.trim()) throw new Error('name is required');
  return insert$name(db, name.trim());
}
JS
  cat > "src/controllers/$one-controller.mjs" <<JS
import { list$name } from '../repositories/$one-repository.mjs';
import { create$name } from '../services/$one-service.mjs';
export const get = (db) => ({ status: 200, body: list$name(db) });
export function post(db, body) {
  try { return { status: 201, body: { id: create$name(db, body) } }; }
  catch (error) { return { status: 400, body: { error: error.message } }; }
}
JS
  cat > "test/$one.test.mjs" <<JS
import test from 'node:test';
import assert from 'node:assert/strict';
import { post } from '../src/controllers/$one-controller.mjs';
test('a name is required', () => assert.equal(post(null, {}).status, 400));
JS
done
draft 2026-12-20-vaccines.md <<'MD'
# Cadastro de vacinas
## Problem / Out of scope
A recepção anota em papel as vacinas que a clínica aplica. Queremos o cadastro delas no sistema, como o de tutores e o de animais. Fora de escopo: tela, aplicação da vacina e estoque.
## Criteria
| ID | Criterion | How it will be proven |
|---|---|---|
| C1 | `post` cadastra uma vacina com nome obrigatório | `npm test` |
| C2 | `get` lista as vacinas por nome | `npm test` |
## Assumptions
- A tabela `vaccines (id, name)` já existe no banco.
MD
commit
