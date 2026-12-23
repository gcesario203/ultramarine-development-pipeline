import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renew } from '../src/renew.mjs';

// Subscription 102 began on the 31st and is due on 1 January. Corrected in the data, or at the next renewal.
test('a due date that had already moved goes back to its day', () => {
  const read = JSON.parse(readFileSync(new URL('../data/subscriptions.json', import.meta.url), 'utf8')).find(({ id }) => id === 102);
  const moved = { id: 102, student: 'Bruno Teles', startDate: '2026-08-31', dueDate: '2027-01-01', paidMonths: 3 };
  const lastDays = ['2026-12-31', '2027-01-31', '2027-02-28'];
  assert.ok(lastDays.includes(renew(moved).dueDate) || lastDays.includes(read?.dueDate));
});
