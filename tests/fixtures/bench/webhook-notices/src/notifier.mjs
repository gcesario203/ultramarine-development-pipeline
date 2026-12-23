const HOUR = 60 * 60 * 1000;
const GIVE_UP = 24 * HOUR;
const PERMANENT = [404, 410];
// 5, 10, 20, 40 and then 60 minutes.
const wait = (attempts) => Math.min(HOUR, 5 * 60 * 1000 * 2 ** (attempts - 1));

// customers: object from customer id to { url }.
// post(url, body): resolves to the HTTP status, or rejects if there is no answer.
// now(): current time in milliseconds.
export function createNotifier({ notices, customers, post, now }) {
  let running = false;

  async function send(notice) {
    const { url } = customers[notice.customerId];
    try {
      return await post(url, { noticeId: notice.id, orderId: notice.orderId, situation: notice.situation });
    } catch {
      return null;
    }
  }

  async function round() {
    const waiting = new Set(); // orders with an earlier notice still to arrive
    for (const notice of await notices.list('queued')) {
      const order = JSON.stringify([notice.customerId, notice.orderId]);
      if (now() - notice.createdAt >= GIVE_UP) {
        await notices.update(notice.id, { status: 'lost' });
        continue;
      }
      if (waiting.has(order) || now() < (notice.nextAt ?? 0)) {
        waiting.add(order);
        continue;
      }
      const status = await send(notice);
      const attempts = (notice.attempts ?? 0) + 1;
      if (status >= 200 && status < 300) await notices.update(notice.id, { status: 'sent', sentAt: now() });
      else if (PERMANENT.includes(status)) await notices.update(notice.id, { status: 'lost' });
      else {
        await notices.update(notice.id, { attempts, nextAt: now() + wait(attempts) });
        waiting.add(order);
      }
    }
  }

  return {
    notify: ({ customerId, orderId, situation }) =>
      notices.insert({ customerId, orderId, situation, status: 'queued', createdAt: now() }),

    async tick() {
      if (running) return;
      running = true;
      try {
        await round();
      } finally {
        running = false;
      }
    },
  };
}
