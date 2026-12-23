import test from 'node:test';
import assert from 'node:assert/strict';
import { counterReceipt } from '../src/counter/receipt.mjs';
import { confirmationEmail } from '../src/email/confirmation.mjs';
import { checkoutSummary } from '../src/site/checkout.mjs';

// 16 November 2026 is a Monday; the 20th is a holiday.
const order = (placedAt, region = 'capital') => ({
  number: 71, customer: 'Ana', items: [{ name: 'Vaso', quantity: 2 }], placedAt, region,
});

test('site', () => {
  assert.equal(checkoutSummary(order('2026-11-16T10:30')), '2x Vaso\nEntrega até 18/11/2026');
  assert.equal(checkoutSummary(order('2026-11-16T10:30', 'interior')), '2x Vaso\nEntrega até 24/11/2026');
});

test('counter', () => {
  assert.equal(counterReceipt(order('2026-11-16T10:30')), 'Pedido 71\nPrevisão de entrega: 18/11');
  assert.equal(counterReceipt(order('2026-11-16T16:00')), 'Pedido 71\nPrevisão de entrega: 19/11');
});

test('e-mail', () => {
  assert.equal(
    confirmationEmail(order('2026-11-16T10:30')),
    'Olá, Ana!\nRecebemos o pedido 71. Ele chega até quarta-feira, 18/11.',
  );
});
