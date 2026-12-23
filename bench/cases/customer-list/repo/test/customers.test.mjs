import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.mjs';
import { createCustomers } from '../src/customers.mjs';
import { mailingCsv } from '../src/mailing.mjs';

const app = createApp(createCustomers([
  { id: 1, name: 'Zeca Lima', email: 'zeca@example.com', newsletter: true },
  { id: 2, name: 'Érica <Lima>', email: 'erica@example.com', newsletter: false },
  { id: 3, name: 'Fábio Alves', email: 'fabio@example.com', newsletter: true },
]));
const getJson = async (path) => JSON.parse(app.handle(path).body);

test('customers in alphabetical order', async () => {
  const { customers } = await getJson('/api/customers');
  assert.deepEqual(customers.map(({ id }) => id), [2, 3, 1]);
  assert.equal(app.handle('/other').status, 404);
});

test('the screen lists the customers', () => {
  const { type, body } = app.handle('/customers');
  assert.equal(type, 'text/html');
  assert.match(body, /3 clientes/);
  assert.match(body, /Érica &#60;Lima&#62;/);
});

test('the mailing has only who asked for the newsletter', async () => {
  assert.equal(await mailingCsv(getJson), 'nome;email\nFábio Alves;fabio@example.com\nZeca Lima;zeca@example.com\n');
});
