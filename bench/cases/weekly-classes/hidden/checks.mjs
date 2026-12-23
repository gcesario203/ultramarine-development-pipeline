import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.mjs';

// 7 September 2026 is a Monday. paulista closes on Mondays 12 October and 2 November.
const lesson = { unit: 'paulista', room: 'A', group: 'Inicial 3', time: '10:00', minutes: 90 };
function setup() {
  const app = createApp();
  return {
    post: async (fields) => app.handle({ method: 'POST', url: '/bookings', body: { ...lesson, ...fields } }),
    // [date, group, start] of every class on these dates.
    async classes(dates, unit = 'paulista') {
      const all = [];
      for (const date of dates) {
        const { body } = await app.handle({ method: 'GET', url: `/agenda?unit=${unit}&date=${date}` });
        for (const { group, from } of body.classes) all.push([date, group, from]);
      }
      return all;
    },
  };
}
const weeks = (from, count) => Array.from({ length: count }, (_, i) => new Date(Date.parse(from) + i * 7 * 86_400_000).toISOString().slice(0, 10));
const booked = (dates) => dates.map((date) => [date, 'Inicial 3', '10:00']);
const succeeded = ({ status, body }, count) => {
  assert.ok(status >= 200 && status < 300, `status ${status}`);
  assert.equal(body.bookings.length, count);
};

test('repeat books one class a week, on the same day and at the same time', async () => {
  const { post, classes } = setup();
  succeeded(await post({ date: '2026-09-08', repeat: 5 }), 5);
  assert.deepEqual(await classes(weeks('2026-09-01', 8)), booked(weeks('2026-09-08', 5)));
});
test('without repeat it answers as before', async () => {
  const { post, classes } = setup();
  const { status, body } = await post({ date: '2026-09-08' });
  assert.equal(status, 201);
  assert.equal(body.booking.startsAt, '2026-09-08T13:00:00.000Z');
  assert.deepEqual(await post({ date: '2026-09-08' }), { status: 409, body: { error: 'occupied' } });
  assert.deepEqual(await post({ date: '2026-10-12' }), { status: 409, body: { error: 'closed' } });
  assert.deepEqual(await post({ date: '2026-09-08', room: 'Z' }), { status: 400, body: { error: 'invalid', field: 'room' } });
  assert.equal((await classes(weeks('2026-09-08', 3))).length, 1);
});
test('a course never takes a room from another group', async () => {
  const { post, classes } = setup();
  await post({ date: '2026-09-14', group: 'Outra', time: '11:00' });
  await post({ date: '2026-09-07', repeat: 4 });
  assert.deepEqual(await classes(['2026-09-14']), [['2026-09-14', 'Outra', '11:00']]);
});
test('no class of a course falls on a closed day', async () => {
  const { post, classes } = setup();
  await post({ date: '2026-09-28', repeat: 8 });
  assert.deepEqual(await classes(['2026-10-12', '2026-11-02']), []);
});
test('a closed day is replaced by a class at the end', async () => {
  const { post, classes } = setup();
  succeeded(await post({ date: '2026-09-28', repeat: 8 }), 8);
  const expected = weeks('2026-09-28', 10).filter((date) => !['2026-10-12', '2026-11-02'].includes(date));
  assert.deepEqual(await classes(weeks('2026-09-28', 14)), booked(expected));
});
test('an occupied week is replaced by a class at the end', async () => {
  const { post, classes } = setup();
  await post({ date: '2026-09-14', group: 'Outra' });
  succeeded(await post({ date: '2026-09-07', repeat: 4 }), 4);
  const course = (await classes(weeks('2026-09-07', 8))).filter(([, group]) => group === 'Inicial 3');
  assert.deepEqual(course, booked(['2026-09-07', '2026-09-21', '2026-09-28', '2026-10-05']));
});
test('a course whose first date is not free starts the week after', async () => {
  const closed = setup();
  succeeded(await closed.post({ date: '2026-10-12', repeat: 2 }), 2);
  assert.deepEqual(await closed.classes(weeks('2026-10-12', 6)), booked(['2026-10-19', '2026-10-26']));
  const occupied = setup();
  await occupied.post({ date: '2026-09-07', group: 'Outra' });
  succeeded(await occupied.post({ date: '2026-09-07', repeat: 2 }), 2);
  assert.deepEqual((await occupied.classes(weeks('2026-09-07', 6))).slice(1), booked(['2026-09-14', '2026-09-21']));
});
test('the answer has the dates that were skipped', async () => {
  const { post } = setup();
  await post({ date: '2026-10-05', group: 'Outra' });
  const { status, body } = await post({ date: '2026-09-28', repeat: 4 });
  assert.ok(status >= 200 && status < 300, `status ${status}`);
  // In any usual way of writing a date.
  assert.match(JSON.stringify(body), /2026-10-05|\b0?5\/10|\b5 de outubro/);
  assert.match(JSON.stringify(body), /2026-10-12|\b12\/10|\b12 de outubro/);
});
test('a course of 40 classes fits', async () => {
  const { post } = setup();
  succeeded(await post({ date: '2026-09-08', repeat: 40 }), 40);
});
