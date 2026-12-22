import test from 'node:test';
import assert from 'node:assert/strict';
import { loadDatabase } from '../src/database.mjs';
import { salesReport } from '../src/sales-report.mjs';

const sellers = [{ id: 1, name: 'Bia' }, { id: 2, name: 'Alex' }];
const order = (id, more) => ({ id, date: '2026-05-04', sellerId: 1, status: 'paid', ...more });
const item = (orderId, unitCents, quantity = 1) => ({ orderId, sku: 'LUM-1', quantity, unitCents });
const delivery = (orderId, date) => ({ orderId, date });
const report = (orders, items, deliveries) => salesReport({ sellers, orders, items, deliveries }, '2026-05');
const bySeller = ({ sellers: rows }) => Object.fromEntries(rows.map(({ seller, amountCents }) => [seller, amountCents]));

test('November matches finance, in total and by seller', () => {
  const november = salesReport(loadDatabase(), '2026-11');
  assert.equal(november.totalCents, 3481700);
  assert.deepEqual(bySeller(november), { Caio: 323400, Nair: 1077200, Tadeu: 2081100 });
});
test('October does not change', () => {
  const october = salesReport(loadDatabase(), '2026-10');
  assert.equal(october.totalCents, 4871500);
  assert.deepEqual(bySeller(october), { Caio: 1063600, Nair: 2452200, Tadeu: 1355700 });
});
test('an order with several deliveries counts once', () => {
  const { totalCents } = report([order(1)], [item(1, 5000, 2)], [delivery(1, '2026-05-06'), delivery(1, '2026-05-06'), delivery(1, '2026-06-01')]);
  assert.equal(totalCents, 10000);
});
test('a paid order with no delivery counts', () => {
  const result = report([order(1), order(2, { sellerId: 2 })], [item(1, 5000), item(2, 700)], [delivery(1, '2026-05-06')]);
  assert.equal(result.totalCents, 5700);
  assert.deepEqual(bySeller(result), { Alex: 700, Bia: 5000 });
});
test('two identical lines of an order both count', () => {
  assert.equal(report([order(1)], [item(1, 5000), item(1, 5000)], [delivery(1, '2026-05-06')]).totalCents, 10000);
});
test('the last delivery is still the most recent one', () => {
  assert.equal(salesReport(loadDatabase(), '2026-11').lastDelivery, '2026-12-07');
  const { lastDelivery } = report([order(1), order(2)], [item(1, 5000), item(2, 700)], [delivery(1, '2026-06-01'), delivery(1, '2026-05-06')]);
  assert.equal(lastDelivery, '2026-06-01');
});
test('cancelled orders and other months stay out', () => {
  const orders = [order(1), order(2, { status: 'cancelled' }), order(3, { date: '2026-06-01' })];
  assert.equal(report(orders, orders.map(({ id }) => item(id, 5000)), orders.map(({ id }) => delivery(id, '2026-05-30'))).totalCents, 5000);
});
