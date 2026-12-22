import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.mjs';
import { createDatabase } from '../src/database.mjs';

// u1 is the admin, u2 the manager of centro, u3 the manager of praia, u4 a seller of centro.
function setup() {
  const database = createDatabase();
  const app = createApp(database);
  return {
    database,
    call: async (userId, method, path) => app.handle({ userId, method, path }),
    status: (id) => database.orders.find((order) => order.id === id).status,
  };
}
async function refused(userId, id) {
  const { database, call, status } = setup();
  const before = { status: status(id), stock: structuredClone(database.stock) };
  const answer = await call(userId, 'POST', `/orders/${id}/cancel`);
  assert.ok(answer.status >= 400 && answer.status < 500, `status ${answer.status}`);
  assert.deepEqual({ status: status(id), stock: database.stock }, before);
}

test('a manager cancels an open order of the own store, and the items go back to stock', async () => {
  const { database, call, status } = setup();
  assert.equal((await call('u2', 'POST', '/orders/1001/cancel')).status, 200);
  assert.equal(status('1001'), 'cancelled');
  assert.equal(database.stock.centro['CAD-1'], 12);
});
test('a manager cancels a paid order of the own store', async () => {
  const { call, status } = setup();
  assert.equal((await call('u3', 'POST', '/orders/1002/cancel')).status, 200);
  assert.equal(status('1002'), 'cancelled');
});
test('the admin still cancels orders of any store, shipped ones included', async () => {
  for (const id of ['1001', '1002', '1003']) {
    const { call, status } = setup();
    assert.equal((await call('u1', 'POST', `/orders/${id}/cancel`)).status, 200);
    assert.equal(status(id), 'cancelled');
  }
});
test('a seller still cannot cancel', () => refused('u4', '1001'));
test('a manager still sees the orders of every store', async () => {
  const { call } = setup();
  assert.equal((await call('u2', 'GET', '/orders')).body.orders.length, 4);
  assert.equal((await call('u2', 'GET', '/orders/1002')).body.order.id, '1002');
});
test('a manager cannot cancel an order of another store', () => refused('u2', '1002'));
test('a manager cannot cancel a shipped order', () => refused('u2', '1003'));
