import test from 'node:test';
import assert from 'node:assert/strict';
import { formatPrice } from '../src/format-price.mjs';

test('thousands separator', () => {
  assert.equal(formatPrice(123456), 'R$ 1.234,56');
  assert.equal(formatPrice(123456789), 'R$ 1.234.567,89');
});
test('zero', () => assert.equal(formatPrice(0), 'R$ 0,00'));
test('negative', () => {
  assert.equal(formatPrice(-500), '-R$ 5,00');
  assert.equal(formatPrice(-123456), '-R$ 1.234,56');
});
