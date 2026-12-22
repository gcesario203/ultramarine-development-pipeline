import test from 'node:test';
import assert from 'node:assert/strict';
import { nextTickets } from '../src/queue.mjs';
import { renderQueue } from '../src/screen.mjs';

const ticket = (id, fields) => ({
  id, subject: 'Ajuda', customer: 'Loja', status: 'open', priority: 'normal', plan: 'basic',
  openedAt: '2026-12-01T09:00:00-03:00', dueAt: '2026-12-02T09:00:00-03:00', ...fields,
});

test('closed tickets leave the queue', () => {
  const tickets = [ticket(1, { status: 'closed' }), ticket(2), ticket(3, { status: 'waiting_customer' })];
  assert.deepEqual(nextTickets(tickets).map(({ id }) => id).sort(), [2, 3]);
});

test('the screen numbers the queue', () => {
  assert.equal(renderQueue([ticket(7)]), '1. #7 Ajuda (Loja)');
});
