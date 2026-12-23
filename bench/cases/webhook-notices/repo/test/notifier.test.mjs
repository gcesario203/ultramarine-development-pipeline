import test from 'node:test';
import assert from 'node:assert/strict';
import { createNotices } from '../src/notices.mjs';
import { createNotifier } from '../src/notifier.mjs';
import { summary } from '../src/panel.mjs';

const customers = { a: { url: 'https://a.example.com' }, b: { url: 'https://b.example.com' } };

test('a notice is sent once, with the order and its situation', async () => {
  const calls = [];
  const notices = createNotices();
  const post = async (url, body) => { calls.push([url, body.orderId, body.situation]); return 200; };
  const notifier = createNotifier({ notices, customers, post, now: () => 0 });
  await notifier.notify({ customerId: 'a', orderId: '7', situation: 'shipped' });
  await notifier.tick();
  await notifier.tick();
  assert.deepEqual(calls, [['https://a.example.com', '7', 'shipped']]);
});

test('the panel counts notices by customer', async () => {
  const notices = createNotices();
  const notifier = createNotifier({ notices, customers, post: async () => 204, now: () => 0 });
  await notifier.notify({ customerId: 'a', orderId: '7', situation: 'shipped' });
  await notifier.tick();
  await notifier.notify({ customerId: 'b', orderId: '8', situation: 'delivered' });
  assert.deepEqual(await summary(notices), {
    a: { queued: 0, sent: 1, lost: 0 },
    b: { queued: 1, sent: 0, lost: 0 },
  });
});
