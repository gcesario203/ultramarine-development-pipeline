import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../src/store.mjs';

test('one row per order', async () => {
  const store = createStore();
  assert.equal(await store.get('42'), null);
  assert.equal(await store.insert('42', { amountCents: 100 }), true);
  assert.equal(await store.insert('42', { amountCents: 999 }), false);
  await store.update('42', { note: 'ok' });
  assert.deepEqual(await store.get('42'), { amountCents: 100, note: 'ok' });
});
