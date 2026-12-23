import test from 'node:test';
import assert from 'node:assert/strict';
import { renew } from '../src/renew.mjs';

// Subscription 102 began on 31 August and has three months paid. It says 1 January, in place of 31 December, so the next one is 31 January.
test('a due date that had already moved goes back to its day', () => {
  const moved = { id: 102, student: 'Bruno Teles', startDate: '2026-08-31', dueDate: '2027-01-01', paidMonths: 3 };
  assert.equal(renew(moved).dueDate, '2027-01-31');
});
