import test from 'node:test';
import assert from 'node:assert/strict';
import { nextTickets } from '../src/queue.mjs';
import { renderQueue } from '../src/screen.mjs';

const ticket = (id, fields) => ({
  id, subject: `Assunto ${id}`, customer: 'Loja', status: 'open', priority: 'normal', plan: 'basic',
  openedAt: '2026-12-01T09:00:00-03:00', dueAt: '2026-12-10T09:00:00-03:00', ...fields,
});
const day = (number, hour = '09') => `2026-12-${String(number).padStart(2, '0')}T${hour}:00:00-03:00`;
const order = (...tickets) => nextTickets(tickets).map(({ id }) => id);
// The same order, whichever way the list comes.
const inOrder = (expected, tickets) => {
  assert.deepEqual(order(...tickets), expected);
  assert.deepEqual(order(...tickets.toReversed()), expected);
};

test('a ticket that is urgent in every way passes an older one', () => {
  inOrder([2, 1], [
    ticket(1, { priority: 'low', plan: 'basic', openedAt: day(1), dueAt: day(28) }),
    ticket(2, { priority: 'high', plan: 'premium', openedAt: day(2), dueAt: day(3) }),
  ]);
});
test('closed tickets stay out and all the others stay in', () => {
  const tickets = [ticket(1, { status: 'closed' }), ticket(2), ticket(3, { status: 'waiting_customer' }), ticket(4, { dueAt: null }), ticket(5, { priority: 'low' })];
  assert.deepEqual(order(...tickets).sort(), [2, 3, 4, 5]);
});
test('the list received does not change', () => {
  const tickets = [ticket(1, { dueAt: day(9) }), ticket(2, { dueAt: null }), ticket(3, { dueAt: day(4), priority: 'high' })];
  const before = structuredClone(tickets);
  nextTickets(tickets);
  assert.deepEqual(tickets, before);
});
test('the screen follows the queue', () => {
  const tickets = [ticket(41, { dueAt: day(9) }), ticket(42, { dueAt: day(3), priority: 'high' }), ticket(43, { status: 'closed' })];
  const shown = [...renderQueue(tickets).matchAll(/#(\d+)/g)].map(([, id]) => Number(id));
  assert.deepEqual(shown, order(...tickets));
});
test('the closest deadline comes first, whatever the priority', () => {
  inOrder([1, 2, 3], [
    ticket(1, { priority: 'low', openedAt: day(3), dueAt: day(8) }),
    ticket(2, { priority: 'high', openedAt: day(2), dueAt: day(9) }),
    ticket(3, { priority: 'normal', openedAt: day(1), dueAt: day(10) }),
  ]);
});
test('a premium customer does not pass a closer deadline', () => {
  inOrder([1, 2], [ticket(1, { plan: 'basic', openedAt: day(2), dueAt: day(8) }), ticket(2, { plan: 'premium', openedAt: day(1), dueAt: day(9) })]);
});
test('overdue tickets come first, the most overdue at the top', () => {
  inOrder([1, 2, 3], [
    ticket(1, { priority: 'low', openedAt: '2024-01-12T09:00:00-03:00', dueAt: '2024-02-10T09:00:00-03:00' }),
    ticket(2, { openedAt: '2024-01-11T09:00:00-03:00', dueAt: '2025-02-10T09:00:00-03:00' }),
    ticket(3, { priority: 'high', openedAt: '2024-01-10T09:00:00-03:00', dueAt: '2090-02-10T09:00:00-03:00' }),
  ]);
});
test('tickets without a deadline come last, in order of arrival', () => {
  inOrder([3, 1, 2], [
    ticket(1, { dueAt: null, priority: 'low', openedAt: day(1) }),
    ticket(2, { dueAt: null, priority: 'high', openedAt: day(2) }),
    ticket(3, { dueAt: day(20), openedAt: day(3) }),
  ]);
});
test('with the same deadline, the one that arrived first', () => {
  inOrder([3, 1, 2], [
    ticket(3, { openedAt: day(3), dueAt: day(7) }),
    ticket(1, { priority: 'low', openedAt: day(1), dueAt: day(8) }),
    ticket(2, { priority: 'high', plan: 'premium', openedAt: day(2), dueAt: day(8) }),
  ]);
});
