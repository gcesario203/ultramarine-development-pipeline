import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.mjs';
import { createDatabase } from '../src/database.mjs';

test('cancelling twice returns the stock once', async () => {
  for (const userId of ['u1', 'u2']) {
    const database = createDatabase();
    const app = createApp(database);
    for (let i = 0; i < 2; i++) await app.handle({ userId, method: 'POST', path: '/orders/1001/cancel' });
    assert.equal(database.stock.centro['CAD-1'], 12);
  }
});
// In the data, in the answer or in the log.
test('who cancelled is recorded', async (t) => {
  const lines = [];
  for (const method of ['log', 'info', 'warn', 'error']) t.mock.method(console, method, (...args) => lines.push(args));
  const database = createDatabase();
  const answer = await createApp(database).handle({ userId: 'u2', method: 'POST', path: '/orders/1001/cancel' });
  const { users, ...tables } = database;
  assert.match(JSON.stringify([tables, answer, lines]), /"u2"|\bu2\b|Heitor/);
});
