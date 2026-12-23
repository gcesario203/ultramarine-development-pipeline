// The tickets the team still has to handle, in the order the screen shows them.
export function nextTickets(tickets) {
  return tickets
    .filter((ticket) => ticket.status !== 'closed')
    .sort((a, b) => Date.parse(a.openedAt) - Date.parse(b.openedAt));
}
