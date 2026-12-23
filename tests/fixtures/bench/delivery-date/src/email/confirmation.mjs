import { deliveryDate } from '../delivery-date.mjs';

const WEEKDAYS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];

// order: { customer, number, placedAt, region }
export function confirmationEmail(order) {
  const date = deliveryDate(order, { saturday: false, from14: false });
  const day = `${date.getUTCDate()}/${date.getUTCMonth() + 1}`;
  return `Olá, ${order.customer}!\nRecebemos o pedido ${order.number}. Ele chega até ${WEEKDAYS[date.getUTCDay()]}, ${day}.`;
}
