import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { exportCsv } from '../src/export.mjs';
import { register } from '../src/register.mjs';
import { findByPhone } from '../src/search.mjs';
import { openStore } from '../src/store.mjs';

function setup(t) {
  const folder = mkdtempSync(join(tmpdir(), 'customers-'));
  t.after(() => rmSync(folder, { recursive: true }));
  const file = join(folder, 'customers.json');
  writeFileSync(file, '[]');
  return { file, store: openStore(file) };
}

test('customers are saved, each with its code', (t) => {
  const { file, store } = setup(t);
  assert.equal(store.add({ name: 'Ana' }).id, 1);
  assert.equal(store.add({ name: 'Rui' }).id, 2);
  assert.deepEqual(openStore(file).all().map(({ name }) => name), ['Ana', 'Rui']);
});

test('a customer needs a name', (t) => {
  const { store } = setup(t);
  assert.throws(() => register(store, { name: ' ' }));
  assert.deepEqual(store.all(), []);
});

test('an empty list has only the header, and finds nobody', (t) => {
  const { store } = setup(t);
  assert.equal(exportCsv(store), '"codigo";"nome";"telefone"\n');
  assert.deepEqual(findByPhone(store, '11 98888-1234'), []);
});
