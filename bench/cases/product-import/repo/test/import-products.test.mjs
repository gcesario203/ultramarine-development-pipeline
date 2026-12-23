import test from 'node:test';
import assert from 'node:assert/strict';
import { createCatalog } from '../src/catalog.mjs';
import { importProducts } from '../src/import-products.mjs';

test('products enter the catalog, and existing ones are updated', () => {
  const catalog = createCatalog([{ sku: 'A1', name: 'Copo', priceCents: 500, stock: 1, photo: 'a1.jpg' }]);
  importProducts('sku;nome;preco;estoque\nA1;Copo azul;7,50;9\nB2;Mesa;1.250,00;2\n', catalog);
  assert.deepEqual(catalog.list(), [
    { sku: 'A1', name: 'Copo azul', priceCents: 750, stock: 9, photo: 'a1.jpg' },
    { sku: 'B2', name: 'Mesa', priceCents: 125000, stock: 2 },
  ]);
});

test('spaces around the cells and Windows line ends do not matter', () => {
  const catalog = createCatalog();
  importProducts('sku;nome;preco;estoque\r\nA1; Copo ;7,50; 9\r\n', catalog);
  assert.deepEqual(catalog.get('A1'), { sku: 'A1', name: 'Copo', priceCents: 750, stock: 9 });
});
