import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { nextTickets } from './queue.mjs';

export function renderQueue(tickets) {
  return nextTickets(tickets)
    .map((ticket, index) => `${index + 1}. #${ticket.id} ${ticket.subject} (${ticket.customer})`)
    .join('\n');
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const file = new URL('../data/tickets.json', import.meta.url);
  console.log(renderQueue(JSON.parse(readFileSync(file, 'utf8'))));
}
