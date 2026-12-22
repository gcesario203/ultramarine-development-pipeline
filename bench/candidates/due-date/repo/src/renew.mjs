import { nextDueDate } from './due-date.mjs';

// Called when a monthly fee is paid. Returns the updated subscription.
export function renew(subscription) {
  return {
    ...subscription,
    dueDate: nextDueDate(subscription.dueDate),
    paidMonths: subscription.paidMonths + 1,
  };
}
