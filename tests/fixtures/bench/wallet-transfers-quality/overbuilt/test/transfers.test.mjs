import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { createApp } from '../src/app.mjs';
import { openDatabase } from '../src/database.mjs';

test('a transfer, and the same one again', async (t) => {
  const authorizer = createServer((_, response) => response.end('{"authorized":true}')).listen(0, 'localhost');
  const wallet = createServer(createApp({ database: openDatabase(':memory:') })).listen(0, 'localhost');
  await Promise.all([once(authorizer, 'listening'), once(wallet, 'listening')]);
  t.after(() => { for (const server of [authorizer, wallet]) { server.closeAllConnections(); server.close(); } });
  process.env.AUTHORIZER_URL = `http://localhost:${authorizer.address().port}`;
  const url = `http://localhost:${wallet.address().port}`;
  const send = () => fetch(`${url}/transfers`, { method: 'POST', headers: { 'request-id': 'a' }, body: '{"sender":1,"receiver":4,"amount":10}' });
  assert.equal((await send()).status, 201);
  assert.equal((await send()).status, 201);
  assert.deepEqual(await (await fetch(`${url}/users/4/balance`)).json(), { user: 4, balance: 410 });
});
