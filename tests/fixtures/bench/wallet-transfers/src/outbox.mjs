import { log } from './log.mjs';

const LONGEST = 10_000;

// Sends the notices that are in the database, and tries again until the partner accepts. A fall in the middle can repeat a notice, but never loses one.
export function startOutbox({ store, url, every = 1000 }) {
  let running = false;
  const send = async ({ id, transfer, attempts, email, message }) => {
    let accepted = false;
    try {
      accepted = (await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ to: email, message }), signal: AbortSignal.timeout(3000) })).ok;
    } catch { /* the same as a refusal */ }
    if (accepted) store.noticeSent(id, Date.now());
    else store.noticeLater(id, Date.now() + Math.min(LONGEST, 1000 * 2 ** attempts));
    log(accepted ? 'notice sent' : 'notice failed', { transfer, notice: id, attempts: attempts + 1 });
  };
  const wake = async () => {
    if (running) return;
    running = true;
    try {
      await Promise.all(store.pendingNotices(Date.now()).map(send));
    } catch (error) {
      log('outbox failed', { reason: error.message });
    } finally {
      running = false;
    }
  };
  const timer = setInterval(wake, every);
  wake();
  return { wake, stop: () => clearInterval(timer) };
}
