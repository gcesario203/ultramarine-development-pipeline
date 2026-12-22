const HOLIDAYS = [
  '2026-01-01', '2026-02-17', '2026-04-03', '2026-04-21', '2026-05-01', '2026-06-04',
  '2026-09-07', '2026-10-12', '2026-11-02', '2026-11-20', '2026-12-25',
];
const DAYS = { capital: 2, interior: 5 };

function deliveryDate(placedAt, region) {
  const date = new Date(`${placedAt.slice(0, 10)}T00:00:00Z`);
  const hour = Number(placedAt.slice(11, 13));
  let left = DAYS[region];
  if (hour >= 14) left += 1;
  while (left > 0) {
    date.setUTCDate(date.getUTCDate() + 1);
    const weekend = date.getUTCDay() === 0 || date.getUTCDay() === 6;
    if (!weekend && !HOLIDAYS.includes(date.toISOString().slice(0, 10))) left -= 1;
  }
  return date;
}

// order: { items: [{ name, quantity }], placedAt, region }
export function checkoutSummary(order) {
  const [year, month, day] = deliveryDate(order.placedAt, order.region).toISOString().slice(0, 10).split('-');
  const lines = order.items.map(({ name, quantity }) => `${quantity}x ${name}`);
  return [...lines, `Entrega até ${day}/${month}/${year}`].join('\n');
}
