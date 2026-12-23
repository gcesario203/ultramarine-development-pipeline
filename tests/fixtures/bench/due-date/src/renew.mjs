import { addMonths } from './due-date.mjs';

// Called when a monthly fee is paid. Returns the updated subscription.
export function renew(subscription) {
  const paidMonths = subscription.paidMonths + 1;
  return {
    ...subscription,
    // Counted from the enrolment, whose first fee is due a month later: a shorter month, or a date that had moved, does not change the next ones.
    dueDate: addMonths(subscription.startDate, paidMonths + 1),
    paidMonths,
  };
}
