import test from 'node:test';
import assert from 'node:assert/strict';
import { salesReport } from '../src/sales-report.mjs';
import { commissionReport } from '../src/commission-report.mjs';

const database = {
  sellers: [{ id: 1, name: 'Bia' }, { id: 2, name: 'Alex' }],
  orders: [
    { id: 10, date: '2026-05-04', sellerId: 1, status: 'paid' },
    { id: 11, date: '2026-05-20', sellerId: 2, status: 'paid' },
    { id: 12, date: '2026-05-21', sellerId: 2, status: 'cancelled' },
    { id: 13, date: '2026-06-01', sellerId: 1, status: 'paid' },
  ],
  items: [
    { orderId: 10, sku: 'LUM-1', quantity: 2, unitCents: 5000 },
    { orderId: 11, sku: 'TAP-1', quantity: 1, unitCents: 30000 },
    { orderId: 12, sku: 'TAP-1', quantity: 1, unitCents: 30000 },
    { orderId: 13, sku: 'LUM-1', quantity: 1, unitCents: 5000 },
  ],
  deliveries: [10, 11, 12, 13].map((orderId) => ({ orderId, date: `2026-06-${orderId}` })),
};

test('sales of the month by seller', () => {
  assert.deepEqual(salesReport(database, '2026-05'), {
    sellers: [{ seller: 'Alex', amountCents: 30000 }, { seller: 'Bia', amountCents: 10000 }],
    totalCents: 40000,
    lastDelivery: '2026-06-11',
  });
});

test('commission is 5% of the sales', () => {
  assert.deepEqual(commissionReport(database, '2026-05'), [
    { seller: 'Alex', commissionCents: 1500 },
    { seller: 'Bia', commissionCents: 500 },
  ]);
});
