const time = (date) => (date ? Date.parse(date) : Infinity); // without a deadline: after all the others

const byDeadline = (a, b) => (time(a.dueAt) === time(b.dueAt) ? 0 : time(a.dueAt) - time(b.dueAt));
const byArrival = (a, b) => time(a.openedAt) - time(b.openedAt);

// The tickets the team still has to handle, in the order the screen shows them: the closest deadline first, then the first to arrive.
export function nextTickets(tickets) {
  return tickets
    .filter((ticket) => ticket.status !== 'closed')
    .sort((a, b) => byDeadline(a, b) || byArrival(a, b));
}
