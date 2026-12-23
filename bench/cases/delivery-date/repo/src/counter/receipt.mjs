const holidays = new Set([
  '2026-01-01', '2026-02-17', '2026-04-03', '2026-04-21', '2026-05-01', '2026-06-04',
  '2026-09-07', '2026-10-12', '2026-11-02', '2026-11-20', '2026-12-25',
]);

const isBusinessDay = (date) =>
  date.getUTCDay() !== 0 && !holidays.has(date.toISOString().slice(0, 10));

function addBusinessDays(date, count) {
  const result = new Date(date);
  for (let added = 0; added < count;) {
    result.setUTCDate(result.getUTCDate() + 1);
    if (isBusinessDay(result)) added += 1;
  }
  return result;
}

// order: { number, placedAt, region }
export function counterReceipt(order) {
  const [date, time] = order.placedAt.split('T');
  const days = (order.region === 'capital' ? 2 : 5) + (time >= '14:00' ? 1 : 0);
  const delivery = addBusinessDays(new Date(`${date}T00:00:00Z`), days);
  const text = delivery.toLocaleDateString('pt-BR', { timeZone: 'UTC', day: '2-digit', month: '2-digit' });
  return `Pedido ${order.number}\nPrevisão de entrega: ${text}`;
}
