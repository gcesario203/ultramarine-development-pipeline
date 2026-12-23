import test from 'node:test';
import assert from 'node:assert/strict';
import { nextDueDate } from '../src/due-date.mjs';
import { renew } from '../src/renew.mjs';

test('same day in the following month', () => {
  assert.equal(nextDueDate('2026-03-15'), '2026-04-15');
  assert.equal(nextDueDate('2026-12-10'), '2027-01-10');
});

test('renewing moves the due date and counts the month', () => {
  const subscription = { id: 1, student: 'Ana', startDate: '2026-03-15', dueDate: '2026-04-15', paidMonths: 0 };
  assert.deepEqual(renew(subscription), { ...subscription, dueDate: '2026-05-15', paidMonths: 1 });
});
