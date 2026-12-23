import test from 'node:test';
import assert from 'node:assert/strict';
import { nextDueDate } from '../src/due-date.mjs';
import { renew } from '../src/renew.mjs';

const next = (dates) => { for (const [from, to] of Object.entries(dates)) assert.equal(nextDueDate(from), to, from); };

test('the 31st becomes the last day of a month with 30 days', () => {
  next({ '2026-03-31': '2026-04-30', '2026-05-31': '2026-06-30', '2026-08-31': '2026-09-30', '2026-10-31': '2026-11-30' });
});
test('at the end of January the due date is the last day of February', () => {
  next({ '2026-01-31': '2026-02-28', '2026-01-30': '2026-02-28', '2026-01-29': '2026-02-28', '2026-01-28': '2026-02-28' });
});
test('in a leap year February goes up to the 29th', () => {
  next({ '2028-01-31': '2028-02-29', '2028-01-30': '2028-02-29', '2028-01-29': '2028-02-29', '2028-01-28': '2028-02-28' });
});
test('a day that the next month has stays the same, also into the next year', () => {
  next({ '2026-03-15': '2026-04-15', '2026-04-30': '2026-05-30', '2026-07-31': '2026-08-31', '2026-12-10': '2027-01-10', '2026-12-31': '2027-01-31', '2026-11-01': '2026-12-01' });
});
test('the result does not depend on the time zone of the machine', (t) => {
  const before = process.env.TZ;
  t.after(() => { if (before === undefined) delete process.env.TZ; else process.env.TZ = before; });
  for (const zone of ['Pacific/Kiritimati', 'America/Sao_Paulo', 'Pacific/Pago_Pago']) {
    process.env.TZ = zone;
    next({ '2026-01-31': '2026-02-28', '2026-03-15': '2026-04-15', '2026-12-31': '2027-01-31' });
  }
});
test('renewing still counts the month and keeps the rest', () => {
  const subscription = { id: 7, student: 'Ana', startDate: '2026-03-15', dueDate: '2026-04-15', paidMonths: 4 };
  const { id, student, startDate, dueDate, paidMonths } = renew(subscription);
  assert.deepEqual({ id, student, startDate, dueDate, paidMonths }, { ...subscription, dueDate: '2026-05-15', paidMonths: 5 });
});
test('after a shorter month the due date goes back to the day of the enrolment', () => {
  for (const [day, expected] of [
    ['31', ['2026-02-28', '2026-03-31', '2026-04-30', '2026-05-31']],
    ['30', ['2026-02-28', '2026-03-30', '2026-04-30', '2026-05-30']],
    ['29', ['2026-02-28', '2026-03-29', '2026-04-29', '2026-05-29']],
  ]) {
    let subscription = { id: 1, student: 'Ana', startDate: `2025-12-${day}`, dueDate: `2026-01-${day}`, paidMonths: 0 };
    const dates = expected.map(() => { subscription = renew(subscription); return subscription.dueDate; });
    assert.deepEqual(dates, expected);
  }
});
