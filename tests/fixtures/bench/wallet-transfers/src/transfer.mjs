import { randomUUID } from 'node:crypto';
import { checkAuthorization, checkOrder, dayOf, noticesOf } from './rules.mjs';

// The authorizer is asked with nothing locked. What it was asked about can change meanwhile, so the rules are checked again in the transaction that moves the money.
export function createTransfer({ store, authorize, noticesReady, now = () => new Date() }) {
  return async (order, code) => {
    const situation = () => ({ sender: store.user(order.sender), receiver: store.user(order.receiver), sentToday: store.sentOn(order.sender, dayOf(now())) });
    const before = store.transferOf(order.sender, code);
    if (before) return before;
    checkOrder(order, situation());
    const answer = await authorize(order);
    checkAuthorization(order, answer);
    const transfer = store.atOnce(() => {
      const same = store.transferOf(order.sender, code);
      if (same) return same;
      const current = situation();
      checkOrder(order, current);
      const made = { id: randomUUID(), ...order, code, authorization: answer, day: dayOf(now()), at: now().toISOString() };
      store.move(made);
      store.addNotices(made, noticesOf(order, current));
      return made;
    });
    noticesReady();
    return transfer;
  };
}
