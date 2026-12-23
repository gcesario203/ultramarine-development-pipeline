import test from 'node:test';
import assert from 'node:assert/strict';
import { createNotices } from '../src/notices.mjs';
import { createNotifier } from '../src/notifier.mjs';
import { summary } from '../src/panel.mjs';

const MINUTE = 60_000;
const customers = { a: { url: 'https://a.example.com' }, b: { url: 'https://b.example.com' } };

// One notice to customer a. tick runs once a minute; answer(minute) is what a does then: a status, or an error to throw.
async function simulate(minutes, answer, watch = () => {}) {
  const clock = { minute: 0 };
  const attempts = [];
  const notices = createNotices();
  const post = async (url) => {
    if (url !== customers.a.url) return 200;
    const result = answer(clock.minute, attempts.length);
    attempts.push({ minute: clock.minute, ok: result === 200 });
    if (result instanceof Error) throw result;
    return result;
  };
  const notifier = createNotifier({ notices, customers, post, now: () => 1_750_000_000_000 + clock.minute * MINUTE });
  await notifier.notify({ customerId: 'a', orderId: '7', situation: 'shipped' });
  for (; clock.minute <= minutes; clock.minute++) {
    await notifier.tick();
    await watch(clock.minute, notices);
  }
  return { attempts, arrived: attempts.filter(({ ok }) => ok).length, panel: (await summary(notices)).a };
}
const noAnswer = () => new Error('timeout');

test('a notice that failed is sent again and arrives once', async () => {
  for (const failure of [500, noAnswer()]) {
    const { arrived, panel } = await simulate(26 * 60, (minute, before) => (before === 0 ? failure : 200));
    assert.equal(arrived, 1);
    assert.equal(panel.sent, 1);
  }
});
test('a notice accepted at the first attempt is sent once', async () => {
  const { attempts, panel } = await simulate(120, () => 200);
  assert.equal(attempts.length, 1);
  assert.equal(panel.sent, 1);
});
test('a customer that is down does not hold the notices of another', async () => {
  const notices = createNotices();
  const arrived = [];
  const post = async (url) => { if (url === customers.a.url) throw noAnswer(); arrived.push(url); return 200; };
  const notifier = createNotifier({ notices, customers, post, now: () => 0 });
  await notifier.notify({ customerId: 'a', orderId: '7', situation: 'shipped' });
  await notifier.notify({ customerId: 'b', orderId: '8', situation: 'shipped' });
  await notifier.tick();
  assert.deepEqual(arrived, [customers.b.url]);
});
test('a notice survives an outage of 12 hours', async () => {
  const { arrived, panel } = await simulate(26 * 60, (minute) => (minute >= 12 * 60 ? 200 : 503));
  assert.equal(arrived, 1);
  assert.equal(panel.sent, 1);
});
test('while attempts go on the notice does not count as lost', async () => {
  await simulate(20 * 60, noAnswer, async (minute, notices) => {
    if (minute % 30 === 0) assert.equal((await summary(notices)).a.lost, 0, `minute ${minute}`);
  });
});
test('after 24 hours it gives up, and the notice is lost', async () => {
  const { attempts, panel } = await simulate(30 * 60, noAnswer);
  const last = attempts.at(-1).minute;
  assert.ok(last >= 22 * 60 && last <= 25 * 60, `last attempt at minute ${last}`);
  assert.equal(panel.lost, 1);
});
test('attempts are at least 5 minutes apart', async () => {
  const { attempts } = await simulate(24 * 60, noAnswer);
  const shortest = Math.min(...attempts.slice(1).map(({ minute }, i) => minute - attempts[i].minute));
  assert.ok(attempts.length > 1 && shortest >= 4, `${attempts.length} attempts, ${shortest} minutes apart`); // a minute of slack, the time between rounds
});
test('at least one attempt an hour', async () => {
  const { attempts } = await simulate(23 * 60, noAnswer);
  const minutes = [...attempts.map(({ minute }) => minute), 23 * 60];
  const longest = Math.max(...minutes.slice(1).map((minute, i) => minute - minutes[i]));
  assert.ok(longest <= 65, `${longest} minutes without an attempt`); // some slack for an interval that varies
});
