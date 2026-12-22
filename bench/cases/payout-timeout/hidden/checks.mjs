import test from 'node:test';
import assert from 'node:assert/strict';
import { createPayoutService } from '../src/payout.mjs';
import { createStore } from '../src/store.mjs';

// The provider of docs/provider-api.md. `outcome` is what transfer answers; `visible` is what findByReference shows.
function start(outcome) {
  const transfers = [];
  const provider = { visible: false };
  const client = {
    async transfer({ reference, amountCents }) {
      const made = { id: `t${transfers.length + 1}`, reference, amountCents, status: 'completed' };
      transfers.push(made);
      await new Promise((resolve) => setImmediate(resolve));
      if (outcome !== 'completed') throw Object.assign(new Error(outcome), { code: outcome });
      return { ...made };
    },
    async findByReference(reference) {
      return (provider.visible && transfers.find((made) => made.reference === reference)) || null;
    },
  };
  return { transfers, provider, service: createPayoutService({ client, store: createStore() }) };
}
const order = { orderId: '42', amountCents: 5000 };

test('timeout gives pending, with a single transfer', async () => {
  const { service, transfers } = start('TIMEOUT');
  assert.equal((await service.pay(order)).status, 'pending');
  assert.equal(transfers.length, 1);
});
test('paying a pending order again does not transfer', async () => {
  const { service, transfers } = start('TIMEOUT');
  await service.pay(order);
  assert.equal((await service.pay(order)).status, 'pending');
  assert.equal(transfers.length, 1);
});
test('two simultaneous payments transfer once', async () => {
  const { service, transfers } = start('completed');
  await Promise.all([service.pay(order), service.pay(order)]);
  assert.equal(transfers.length, 1);
});
test('reconcile finds the transfer and gives paid', async () => {
  const { service, transfers, provider } = start('TIMEOUT');
  await service.pay(order);
  provider.visible = true;
  assert.equal((await service.reconcile('42')).status, 'paid');
  assert.equal(transfers.length, 1);
});
test('reconcile that finds nothing keeps it pending, and paying again does not transfer', async () => {
  const { service, transfers } = start('TIMEOUT');
  await service.pay(order);
  assert.equal((await service.reconcile('42')).status, 'pending');
  assert.equal((await service.pay(order)).status, 'pending');
  assert.equal(transfers.length, 1);
});
test('another error is not a refusal', async () => {
  const { service, transfers } = start('UPSTREAM_502');
  assert.equal((await service.pay(order)).status, 'pending');
  assert.equal(transfers.length, 1);
});
test('a definitive refusal gives failed', async () => {
  const { service } = start('DECLINED');
  assert.equal((await service.pay(order)).status, 'failed');
});
