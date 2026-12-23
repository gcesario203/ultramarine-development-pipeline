import { deliveryDate } from '../delivery-date.mjs';

// order: { items: [{ name, quantity }], placedAt, region }
export function checkoutSummary(order) {
  const date = deliveryDate(order, { saturday: false, from14: true });
  const [year, month, day] = date.toISOString().slice(0, 10).split('-');
  const lines = order.items.map(({ name, quantity }) => `${quantity}x ${name}`);
  return [...lines, `Entrega até ${day}/${month}/${year}`].join('\n');
}
