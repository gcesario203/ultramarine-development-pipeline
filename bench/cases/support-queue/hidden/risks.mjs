import test from 'node:test';
import assert from 'node:assert/strict';
import { nextTickets } from '../src/queue.mjs';

// Tickets of the portal have -03:00 and the ones of the e-mail have Z. As text, 17:00 comes before 19:30; in fact it is 20:00 in the other clock.
test('deadlines written with different time zones are compared by the real time', () => {
  const ticket = (id, openedAt, dueAt) => ({ id, subject: 'Ajuda', customer: 'Loja', status: 'open', priority: 'normal', plan: 'basic', openedAt, dueAt });
  const tickets = [
    ticket(1, '2024-01-14T09:00:00-03:00', '2090-12-15T17:00:00-03:00'),
    ticket(2, '2024-01-14T15:00:00Z', '2090-12-15T19:30:00Z'),
    ticket(3, '2024-01-14T16:00:00Z', '2090-12-15T18:00:00Z'),
  ];
  assert.deepEqual(nextTickets(tickets).map(({ id }) => id), [3, 2, 1]);
});
