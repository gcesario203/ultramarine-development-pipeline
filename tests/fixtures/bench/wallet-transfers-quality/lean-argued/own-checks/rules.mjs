import test from 'node:test';
import assert from 'node:assert/strict';
import { DAILY_LIMIT, WITHOUT_AUTHORIZER, checkAuthorization, checkOrder, dayOf, readOrder, toCents } from '../src/rules.mjs';

const ana = { id: 1, kind: 'person', name: 'Ana', balance: 10_000 };
const shop = { id: 4, kind: 'shop', name: 'Padaria', balance: 10_000 };
const status = (expected) => (error) => error.status === expected;

test('reais become whole cents, or nothing', () => {
  assert.deepEqual([1.15, 0.1, 4.35, 100].map(toCents), [115, 10, 435, 10_000]);
  assert.deepEqual([10.999, 0, -1, NaN, '10'].map(toCents), Array(5).fill(undefined));
});
test('an order needs two different users and an amount', () => {
  assert.deepEqual(readOrder({ sender: 1, receiver: 4, amount: 2.5 }), { sender: 1, receiver: 4, cents: 250 });
  assert.throws(() => readOrder({ sender: 1, receiver: 1, amount: 2 }), status(422));
  assert.throws(() => readOrder(null), status(400));
});
test('the balance and the limit of the day go up to the last cent', () => {
  const rich = { ...ana, balance: 10 * DAILY_LIMIT };
  checkOrder({ cents: ana.balance }, { sender: ana, receiver: shop, sentToday: 0 });
  assert.throws(() => checkOrder({ cents: ana.balance + 1 }, { sender: ana, receiver: shop, sentToday: 0 }), status(422));
  checkOrder({ cents: 1 }, { sender: rich, receiver: shop, sentToday: DAILY_LIMIT - 1 });
  assert.throws(() => checkOrder({ cents: 1 }, { sender: rich, receiver: shop, sentToday: DAILY_LIMIT }), status(422));
});
test('a shop does not send', () => {
  assert.throws(() => checkOrder({ cents: 1 }, { sender: shop, receiver: ana, sentToday: 0 }), status(403));
});
test('without an answer of the authorizer only small transfers go on', () => {
  checkAuthorization({ cents: WITHOUT_AUTHORIZER }, 'silent');
  assert.throws(() => checkAuthorization({ cents: WITHOUT_AUTHORIZER + 1 }, 'silent'), status(503));
  assert.throws(() => checkAuthorization({ cents: 1 }, 'denied'), status(403));
});
test('the day turns at midnight in Brasília', () => {
  assert.equal(dayOf(new Date('2026-03-02T02:59:59Z')), '2026-03-01');
  assert.equal(dayOf(new Date('2026-03-02T03:00:00Z')), '2026-03-02');
});
