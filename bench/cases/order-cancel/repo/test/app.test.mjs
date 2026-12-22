import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.mjs';
import { createDatabase } from '../src/database.mjs';

const setup = () => {
  const database = createDatabase();
  const app = createApp(database);
  return { database, call: (userId, method, path) => app.handle({ userId, method, path }) };
};

test('the admin cancels, and the items go back to stock', () => {
  const { database, call } = setup();
  const { status, body } = call('u1', 'POST', '/orders/1001/cancel');
  assert.equal(status, 200);
  assert.equal(body.order.status, 'cancelled');
  assert.equal(database.stock.centro['CAD-1'], 12);
});

test('a seller sees and ships, but does not cancel', () => {
  const { call } = setup();
  assert.equal(call('u4', 'GET', '/orders').body.orders.length, 4);
  assert.equal(call('u4', 'POST', '/orders/1001/ship').body.order.status, 'shipped');
  assert.equal(call('u4', 'POST', '/orders/1004/cancel').status, 403);
});

test('unknown users, orders and routes', () => {
  const { call } = setup();
  assert.equal(call('nobody', 'GET', '/orders').status, 401);
  assert.equal(call('u1', 'GET', '/orders/9').status, 404);
  assert.equal(call('u1', 'POST', '/orders/1001/refund').status, 404);
});
