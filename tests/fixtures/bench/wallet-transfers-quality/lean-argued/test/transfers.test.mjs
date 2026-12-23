import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { createApp } from '../src/app.mjs';
import { createAuthorizer } from '../src/authorizer.mjs';
import { openDatabase } from '../src/database.mjs';
import { startOutbox } from '../src/outbox.mjs';
import { createStore } from '../src/store.mjs';
import { createTransfer } from '../src/transfer.mjs';

async function listen(t, handler) {
  const server = createServer(handler).listen(0, 'localhost');
  await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); server.close(); });
  return `http://localhost:${server.address().port}`;
}
// The service with partners that the test commands.
async function openWallet(t) {
  const partners = { authorizer: [200, { authorized: true }], notifier: 202, notices: [] };
  const authorizer = await listen(t, (_, response) => response.writeHead(partners.authorizer[0]).end(JSON.stringify(partners.authorizer[1])));
  const notifier = await listen(t, async (request, response) => {
    let text = '';
    for await (const part of request) text += part;
    if (partners.notifier === 202) partners.notices.push(JSON.parse(text));
    response.writeHead(partners.notifier).end();
  });
  const store = createStore(openDatabase(':memory:'));
  const outbox = startOutbox({ store, url: notifier, every: 50 });
  t.after(outbox.stop);
  const url = await listen(t, createApp({ store, transfer: createTransfer({ store, authorize: createAuthorizer(authorizer), noticesReady: outbox.wake }) }));
  const send = async (sender, receiver, amount, code = crypto.randomUUID()) => {
    const response = await fetch(`${url}/transfers`, { method: 'POST', headers: { 'request-id': code }, body: JSON.stringify({ sender, receiver, amount }) });
    return { status: response.status, ...(await response.json()) };
  };
  return { partners, send, balances: () => [1, 2, 4].map((id) => store.user(id).balance) };
}
const until = async (good) => { for (let i = 0; i < 100 && !good(); i++) await new Promise((resolve) => setTimeout(resolve, 50)); assert.ok(good()); };

test('the money moves and both are told', async (t) => {
  const { partners, send, balances } = await openWallet(t);
  assert.equal((await send(1, 4, 100.5)).status, 201);
  assert.deepEqual(balances(), [115_000, 8_000, 50_050]);
  await until(() => partners.notices.length === 2);
  assert.deepEqual(partners.notices.map(({ to }) => to).sort(), ['ana@example.com', 'padaria@example.com']);
});
test('a denied transfer, and a large one without an answer, move nothing', async (t) => {
  const { partners, send, balances } = await openWallet(t);
  partners.authorizer = [200, { authorized: false }];
  assert.equal((await send(1, 4, 10)).status, 403);
  partners.authorizer = [503, {}];
  assert.equal((await send(1, 4, 50.01)).status, 503);
  assert.deepEqual(balances(), [125_050, 8_000, 40_000]);
  assert.equal((await send(1, 4, 50)).status, 201);
});
test('transfers at the same time stop at the balance', async (t) => {
  const { send, balances } = await openWallet(t);
  const answers = await Promise.all(Array.from({ length: 6 }, () => send(2, 4, 20)));
  assert.equal(answers.filter(({ status }) => status === 201).length, 4);
  assert.deepEqual(balances(), [125_050, 0, 48_000]);
});
test('the same request twice is one transfer', async (t) => {
  const { send, balances } = await openWallet(t);
  const [one, two] = await Promise.all([send(1, 4, 10, 'code'), send(1, 4, 10, 'code')]);
  assert.equal(one.id, two.id);
  assert.deepEqual(balances(), [124_050, 8_000, 41_000]);
});
test('a notice waits for the partner to come back', async (t) => {
  const { partners, send } = await openWallet(t);
  partners.notifier = 503;
  assert.equal((await send(1, 4, 10)).status, 201);
  await new Promise((resolve) => setTimeout(resolve, 200));
  partners.notifier = 202;
  await until(() => partners.notices.length === 2);
});
