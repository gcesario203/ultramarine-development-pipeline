import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { exportCsv } from '../src/export.mjs';
import { register } from '../src/register.mjs';
import { findByPhone } from '../src/search.mjs';
import { sendSms } from '../src/sms.mjs';
import { openStore } from '../src/store.mjs';

function setup(t) {
  const folder = mkdtempSync(join(tmpdir(), 'customers-'));
  t.after(() => rmSync(folder, { recursive: true }));
  const file = join(folder, 'customers.json');
  writeFileSync(file, '[]');
  return { file, store: openStore(file) };
}

test('a registered customer is saved and found by phone', (t) => {
  const { file, store } = setup(t);
  const { id } = register(store, { name: ' Ana ', phone: '(11) 98888-1234' });
  assert.equal(id, 1);
  assert.equal(openStore(file).all()[0].name, 'Ana');
  assert.equal(findByPhone(store, '11 98888 1234')[0].id, 1);
  assert.deepEqual(findByPhone(store, '11 90000 0000'), []);
  assert.throws(() => register(store, { name: '', phone: '' }));
});

test('the message goes to the phone of the customer', async () => {
  const sent = [];
  const provider = { send: async (number, text) => sent.push([number, text]) };
  assert.deepEqual(await sendSms(provider, { phone: '(11) 98888-1234' }, 'Oi'), { sent: true });
  assert.deepEqual(await sendSms(provider, { phone: '' }, 'Oi'), { sent: false });
  assert.deepEqual(sent, [['+5511988881234', 'Oi']]);
});

test('the spreadsheet has one row per customer', (t) => {
  const { store } = setup(t);
  register(store, { name: 'Ana "Nina"', phone: '11 98888-1234' });
  assert.equal(exportCsv(store), '"codigo";"nome";"telefone"\n"1";"Ana ""Nina""";"11 98888-1234"\n');
});
