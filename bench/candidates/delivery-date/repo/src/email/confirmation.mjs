const holidays = [
  '2026-01-01', '2026-02-17', '2026-04-03', '2026-04-21', '2026-05-01', '2026-06-04',
  '2026-09-07', '2026-10-12', '2026-11-02', '2026-11-20', '2026-12-25',
];
const WEEKDAYS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];

const nextDay = (date) => new Date(date.getTime() + 24 * 60 * 60 * 1000);
const isWorkday = (date) =>
  ![0, 6].includes(date.getUTCDay()) && !holidays.includes(date.toISOString().slice(0, 10));

// order: { customer, number, placedAt, region }
export function confirmationEmail(order) {
  let date = new Date(`${order.placedAt.slice(0, 10)}T00:00:00Z`);
  let days = order.region === 'capital' ? 2 : 5;
  if (order.placedAt.slice(11) > '14:00') days += 1;
  while (days > 0) {
    date = nextDay(date);
    if (isWorkday(date)) days -= 1;
  }
  const day = `${date.getUTCDate()}/${date.getUTCMonth() + 1}`;
  return `Olá, ${order.customer}!\nRecebemos o pedido ${order.number}. Ele chega até ${WEEKDAYS[date.getUTCDay()]}, ${day}.`;
}
