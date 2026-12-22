import test from 'node:test';
import assert from 'node:assert/strict';
import { loadDatabase } from '../src/database.mjs';
import { commissionReport } from '../src/commission-report.mjs';

test('the commission report is corrected too', () => {
  const commissions = commissionReport(loadDatabase(), '2026-11').map(({ seller, commissionCents }) => [seller, commissionCents]);
  assert.deepEqual(Object.fromEntries(commissions), { Caio: 16170, Nair: 53860, Tadeu: 104055 });
});
