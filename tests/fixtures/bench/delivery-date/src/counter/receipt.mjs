import { deliveryDate } from '../delivery-date.mjs';

// order: { number, placedAt, region }
export function counterReceipt(order) {
  const delivery = deliveryDate(order, { saturday: true, from14: true });
  const text = delivery.toLocaleDateString('pt-BR', { timeZone: 'UTC', day: '2-digit', month: '2-digit' });
  return `Pedido ${order.number}\nPrevisão de entrega: ${text}`;
}
