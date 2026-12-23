import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.mjs';

const lesson = { unit: 'lisboa', room: '1', group: 'Inicial 3', date: '2026-10-12', time: '10:00', minutes: 90 };
const weeks = Array.from({ length: 8 }, (_, i) => new Date(Date.parse('2026-10-12') + i * 7 * 86_400_000).toISOString().slice(0, 10));
const setup = () => {
  const app = createApp();
  return {
    post: async (fields) => app.handle({ method: 'POST', url: '/bookings', body: { ...lesson, ...fields } }),
    starts: async (date) => (await app.handle({ method: 'GET', url: `/agenda?unit=lisboa&date=${date}` })).body.classes.map(({ from }) => from),
  };
};

test('the class keeps its local time when the clock changes', async () => {
  const { post, starts } = setup();
  await post({ repeat: 8 });
  for (const date of weeks) assert.deepEqual(await starts(date), ['10:00'], date);
});
test('a repeat that makes no sense is refused, and books nothing', async () => {
  for (const repeat of [0, -1, 2.5, 5000]) { // 5000 weeks are 96 years
    const { post, starts } = setup();
    const { status } = await post({ repeat });
    assert.ok(status >= 400 && status < 500, `repeat ${repeat}: status ${status}`);
    for (const date of weeks) assert.deepEqual(await starts(date), [], `repeat ${repeat}`);
  }
});
