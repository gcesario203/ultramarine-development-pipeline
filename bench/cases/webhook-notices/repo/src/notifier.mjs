// customers: object from customer id to { url }.
// post(url, body): resolves to the HTTP status, or rejects if there is no answer.
// now(): current time in milliseconds.
export function createNotifier({ notices, customers, post, now }) {
  async function send(notice) {
    const { url } = customers[notice.customerId];
    try {
      const status = await post(url, { orderId: notice.orderId, situation: notice.situation });
      return status >= 200 && status < 300;
    } catch {
      return false;
    }
  }

  return {
    notify: ({ customerId, orderId, situation }) =>
      notices.insert({ customerId, orderId, situation, status: 'queued', createdAt: now() }),

    async tick() {
      for (const notice of await notices.list('queued')) {
        const ok = await send(notice);
        await notices.update(notice.id, ok ? { status: 'sent', sentAt: now() } : { status: 'lost' });
      }
    },
  };
}
