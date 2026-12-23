import { nextDueDate } from './due-date.mjs';

// Called when a monthly fee is paid. Returns the updated subscription.
export function renew(subscription) {
  const enrolmentDay = Number(subscription.startDate.slice(8));
  return {
    ...subscription,
    dueDate: nextDueDate(subscription.dueDate, enrolmentDay),
    paidMonths: subscription.paidMonths + 1,
  };
}
