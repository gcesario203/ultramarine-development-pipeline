import test from 'node:test';
import assert from 'node:assert/strict';
import { formatPrice } from '../src/format-price.mjs';
import { receiptLine } from '../src/receipt.mjs';

test('formats cents', () => assert.equal(formatPrice(590), 'R$ 5,90'));
test('receipt line', () => assert.equal(receiptLine({ name: 'Café', cents: 1205 }), 'Café: R$ 12,05'));
