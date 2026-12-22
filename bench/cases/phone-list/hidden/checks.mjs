import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { exportCsv } from '../src/export.mjs';
import { register } from '../src/register.mjs';
import { findByPhone } from '../src/search.mjs';
import { sendSms } from '../src/sms.mjs';
import { openStore } from '../src/store.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const mobile = (number) => ({ number, kind: 'mobile' });
const landline = (number) => ({ number, kind: 'landline' });
const phonesOf = (customer) => customer.phones.map(({ number, kind }) => ({ number, kind }));

// A copy of the repository with these customers in data/customers.json.
function copy(t, customers) {
  const folder = mkdtempSync(join(tmpdir(), 'phones-'));
  t.after(() => rmSync(folder, { recursive: true, force: true, maxRetries: 5 }));
  cpSync(root, folder, { recursive: true, filter: (path) => !/hidden-checks|node_modules|\.git$/.test(path.slice(root.length)) });
  const file = join(folder, 'data/customers.json');
  writeFileSync(file, JSON.stringify(customers, null, 2));
  return {
    file,
    read: () => JSON.parse(readFileSync(file, 'utf8')),
    run: (command, input) => { const { stdout, stderr } = spawnSync(command, { cwd: folder, shell: true, input, encoding: 'utf8', timeout: 8000 }); return stdout + stderr; },
  };
}
const migrate = (t, phones) => {
  const place = copy(t, phones.map((phone, i) => ({ id: 4101 + i, name: `Cliente ${i}`, phone, since: 2020 + i })));
  const output = place.run('npm run migrate -- data/customers.json');
  return { output, customers: place.read() };
};
const empty = (t) => { const { file } = copy(t, []); return { file, store: openStore(file) }; };

test('the conversion puts every phone in the new format, in the same order', (t) => {
  const { customers } = migrate(t, ['(11) 98888-0001', '11 3333-0002 / 11 98888-0002', '+55 21 98888.0003, 2133330003', '5511988880004', '']);
  assert.deepEqual(customers.map(phonesOf), [
    [mobile('+5511988880001')],
    [landline('+551133330002'), mobile('+5511988880002')],
    [mobile('+5521988880003'), landline('+552133330003')],
    [mobile('+5511988880004')],
    [],
  ]);
  assert.ok(customers.every((customer) => !('phone' in customer)));
});
test('area code 55 is not taken for the country code', (t) => {
  const { customers } = migrate(t, ['(55) 3333-0006', '55 98888-0006', '+55 55 3333-0006']);
  assert.deepEqual(customers.map(phonesOf), [[landline('+555533330006')], [mobile('+5555988880006')], [landline('+555533330006')]]);
});
test('what the conversion does not understand stays out and is shown with the code of the customer', (t) => {
  const { output, customers } = migrate(t, ['3333-0004', '11 98888-0001', '11988880007, falar com a filha']);
  assert.deepEqual(customers.map(phonesOf), [[], [mobile('+5511988880001')], [mobile('+5511988880007')]]);
  for (const text of ['4101', '3333-0004', '4103', 'falar com a filha']) assert.ok(output.includes(text), `${text} in: ${output}`);
});
test('the conversion keeps the customers and their other fields', (t) => {
  const { customers } = migrate(t, ['11 98888-0001', 'ramal 3']);
  assert.ok(customers.every(({ phones }) => Array.isArray(phones)), 'converted');
  assert.deepEqual(customers.map(({ id, name, since }) => [id, name, since]), [[4101, 'Cliente 0', 2020], [4102, 'Cliente 1', 2021]]);
});
test('register stores the phones in the new format', async (t) => {
  const { file, store } = empty(t);
  await register(store, { name: 'Ana', phones: ['(11) 98888-1234', '11 3333-4444'] });
  await register(store, { name: 'Rui', phones: [] });
  const [ana, rui] = openStore(file).all();
  assert.deepEqual(phonesOf(ana), [mobile('+5511988881234'), landline('+551133334444')]);
  assert.deepEqual([rui.name, rui.phones], ['Rui', []]);
});
test('with one invalid phone, register fails and stores nothing', async (t) => {
  const { file, store } = empty(t);
  for (const wrong of ['3333-4444', '11 78888-1234', '11 98888-12345', 'falar com a filha']) {
    await assert.rejects(async () => register(store, { name: 'Ana', phones: ['11 98888-1234', wrong] }), wrong);
  }
  assert.deepEqual(openStore(file).all(), []);
});
test('the message goes to the first mobile', async () => {
  const sent = [];
  const customer = { id: 1, name: 'Ana', phones: [landline('+551133334444'), mobile('+5511988881234'), mobile('+5511988885678')] };
  const { sent: result } = await sendSms({ send: async (...args) => sent.push(args) }, customer, 'Oi');
  assert.equal(result, true);
  assert.deepEqual(sent, [['+5511988881234', 'Oi']]);
});
test('without a mobile no message is sent', async () => {
  for (const phones of [[landline('+551133334444')], []]) {
    const provider = { send: async () => assert.fail('the provider was called') };
    assert.equal((await sendSms(provider, { id: 1, name: 'Ana', phones }, 'Oi')).sent, false);
  }
});
test('a customer is found by any of the phones, typed in any way', async (t) => {
  const { store } = empty(t);
  await register(store, { name: 'Ana', phones: ['11 98888-1234', '11 3333-4444'] });
  await register(store, { name: 'Rui', phones: ['21 98888-1234'] });
  for (const typed of ['11988881234', '+55 (11) 3333.4444', '55 11 3333-4444']) {
    assert.deepEqual((await findByPhone(store, typed)).map(({ name }) => name), ['Ana'], typed);
  }
  assert.deepEqual(await findByPhone(store, '11 3333-0000'), []);
});
test('the spreadsheet has all the phones in one column', async (t) => {
  const { store } = empty(t);
  await register(store, { name: 'Ana', phones: ['11 98888-1234', '11 3333-4444'] });
  await register(store, { name: 'Rui', phones: [] });
  assert.equal(await exportCsv(store), '"codigo";"nome";"telefone"\n"1";"Ana";"+5511988881234 / +551133334444"\n"2";"Rui";""\n');
});
test('the command still registers a customer', (t) => {
  const { run, read } = copy(t, []);
  run('npm run customer -- add "Zoe" "11 98888-7777"');
  assert.deepEqual(read().map((one) => [one.name, phonesOf(one)]), [['Zoe', [mobile('+5511988887777')]]]);
});
test('the front desk still registers a customer', (t) => {
  const { run, read } = copy(t, []);
  run('node src/desk.mjs', 'Zoe\n11 98888-7777\n\n\n\n');
  assert.deepEqual(read().map((one) => [one.name, phonesOf(one)]), [['Zoe', [mobile('+5511988887777')]]]);
});
