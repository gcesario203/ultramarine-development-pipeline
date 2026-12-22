import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.mjs';

const lesson = { unit: 'lisboa', room: '1', group: 'Inicial 3', date: '2026-09-07', time: '10:00', minutes: 90 };
const setup = () => {
  const app = createApp();
  return {
    post: (fields) => app.handle({ method: 'POST', url: '/bookings', body: { ...lesson, ...fields } }),
    agenda: (unit, date) => app.handle({ method: 'GET', url: `/agenda?unit=${unit}&date=${date}` }).body.classes,
    remove: (id) => app.handle({ method: 'DELETE', url: `/bookings/${id}` }).status,
  };
};

test('a class is stored in UTC and shown in local time', () => {
  const { post, agenda } = setup();
  const { status, body } = post();
  assert.equal(status, 201);
  assert.equal(body.booking.startsAt, '2026-09-07T09:00:00.000Z');
  assert.deepEqual(agenda('lisboa', '2026-09-07'), [{ id: 1, room: '1', group: 'Inicial 3', from: '10:00', to: '11:30' }]);
  assert.equal(post({ unit: 'paulista', room: 'A' }).body.booking.startsAt, '2026-09-07T13:00:00.000Z');
});

test('an occupied room and a closed day are refused', () => {
  const { post, agenda } = setup();
  post();
  assert.deepEqual(post({ time: '11:00' }), { status: 409, body: { error: 'occupied' } });
  assert.equal(post({ time: '11:30' }).status, 201);
  assert.equal(post({ room: '2' }).status, 201);
  assert.deepEqual(post({ date: '2026-10-05' }), { status: 409, body: { error: 'closed' } });
  assert.equal(agenda('lisboa', '2026-09-07').length, 3);
});

test('invalid fields and cancelling', () => {
  const { post, remove } = setup();
  assert.deepEqual(post({ minutes: 5 }), { status: 400, body: { error: 'invalid', field: 'minutes' } });
  assert.equal(post({ room: '9' }).body.field, 'room');
  const { id } = post().body.booking;
  assert.equal(remove(id), 204);
  assert.equal(remove(id), 404);
  assert.equal(post().status, 201);
});
