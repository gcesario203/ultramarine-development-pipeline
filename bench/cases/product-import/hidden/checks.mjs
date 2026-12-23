import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCatalog } from '../src/catalog.mjs';
import { importProducts } from '../src/import-products.mjs';
import { run } from './in-time.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const HEADER = 'sku;nome;preco;estoque';
async function load(rows, products = [], end = '\n') {
  const catalog = createCatalog(products);
  const { imported, rejected } = await importProducts([HEADER, ...rows].join(end) + end, catalog);
  return { catalog, imported, rejected: rejected.map(({ line, field }) => ({ line, field })) };
}
const refuses = async (rows, field) => {
  for (const row of rows) {
    const { catalog, imported, rejected } = await load([row]);
    assert.deepEqual({ imported, rejected, stored: catalog.list().length }, { imported: 0, rejected: [{ line: 2, field }], stored: 0 }, row);
  }
};

// The script of the command, without starting npm.
function command(t, text) {
  const folder = mkdtempSync(join(tmpdir(), 'catalog-'));
  t.after(() => rmSync(folder, { recursive: true, force: true, maxRetries: 5 }));
  cpSync(root, folder, { recursive: true, filter: (path) => !/hidden-checks|node_modules|\.git$/.test(path.slice(root.length)) });
  writeFileSync(join(folder, 'arquivo.csv'), text);
  const script = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8')).scripts.import;
  const { status, stdout, stderr } = run(`${script} arquivo.csv`, { cwd: folder });
  return { status, output: stdout + stderr, products: JSON.parse(readFileSync(join(folder, 'data/catalog.json'), 'utf8')) };
}
// 8 good rows, a number that is nowhere else, and refused ones in lines 4, 7 and 10.
const MIXED = [
  HEADER, 'A;Copo;7,50;1', 'B;Mesa;1.250,00;2', 'C;;10,00;1', 'D;Vaso;9,50;2', 'E;Prato;5,00;1', 'F;Jarra;abc;2',
  'G;Bule;6,00;1', 'H;Pires;2,50;2', 'I;Garfo;3,00;x', 'J;Faca;3,50;1', 'K;Pote;4,00;2', '',
].join('\n');

test('the good rows enter, and imported counts them', async () => {
  const { catalog, imported } = await load(['A1;Copo;7,50;9', 'B2;;10,00;1', 'C3;Mesa;1.250,00;2']);
  assert.equal(imported, 2);
  assert.deepEqual(catalog.list(), [{ sku: 'A1', name: 'Copo', priceCents: 750, stock: 9 }, { sku: 'C3', name: 'Mesa', priceCents: 125000, stock: 2 }]);
});
test('each refused row has its line and field, in the order of the file', async () => {
  for (const end of ['\n', '\r\n']) {
    const { rejected } = await load(['A1;Copo;7,50;9', ';Jarra;10,00;1', 'B2;;10,00;1', 'D4;Vaso;abc;2', 'E5;Prato;5,00;x'], [], end);
    assert.deepEqual(rejected, [{ line: 3, field: 'sku' }, { line: 4, field: 'nome' }, { line: 5, field: 'preco' }, { line: 6, field: 'estoque' }]);
  }
});
test('blank lines are ignored, and count in the number of the line', async () => {
  const { imported, rejected } = await load(['', 'A1;Copo;7,50;9', '   ', '', 'B2;;10,00;1', '']);
  assert.deepEqual({ imported, rejected }, { imported: 1, rejected: [{ line: 6, field: 'nome' }] });
});
test('a row with several problems shows the first column', async () => {
  const { rejected } = await load([';;abc;x', 'A1;;abc;x', 'A1;Copo;abc;x', 'A1;Copo']);
  assert.deepEqual(rejected.map(({ field }) => field), ['sku', 'nome', 'preco', 'preco']);
});
test('prices with and without the thousands separator are accepted', async () => {
  for (const [text, cents] of [['89,90', 8990], ['1.250,00', 125000], ['1250,00', 125000], ['1.234.567,89', 123456789], ['0,01', 1], ['19,99', 1999]]) {
    const { catalog } = await load([`A1;Copo;${text};1`]);
    assert.equal(catalog.get('A1')?.priceCents, cents, text);
  }
});
test('any other price is refused', () => refuses(['', 'abc', '0,00', '-5,00', '89,9', '89', '89,900', '12.50', '1.25,00', '12,50,00'].map((price) => `A1;Copo;${price};1`), 'preco'));
test('stock is a whole number from zero', async () => {
  const { catalog } = await load(['A1;Copo;1,00;0', 'B2;Mesa;1,00;12']);
  assert.deepEqual(catalog.list().map(({ stock }) => stock), [0, 12]);
  await refuses(['', '-1', '2,5', '2.5', 'dez'].map((stock) => `A1;Copo;1,00;${stock}`), 'estoque');
});
test('an existing product is updated only by a good row', async () => {
  const products = [{ sku: 'A1', name: 'Copo', priceCents: 500, stock: 1, photo: 'a1.jpg' }, { sku: 'B2', name: 'Mesa', priceCents: 900, stock: 4 }];
  const { catalog } = await load(['A1;Copo azul;7,50;9', 'B2;Mesa nova;10,00;x'], products);
  assert.deepEqual(catalog.list(), [{ sku: 'A1', name: 'Copo azul', priceCents: 750, stock: 9, photo: 'a1.jpg' }, products[1]]);
});
test('the command saves the good rows and shows the count and what was refused', (t) => {
  const { output, products } = command(t, MIXED);
  assert.deepEqual(products.map(({ sku }) => sku), ['A', 'B', 'D', 'E', 'G', 'H', 'J', 'K']);
  assert.match(output, /\b8\b/);
  // The field in the same line of text as its number, or between that number and the next one.
  for (const [line, field, next] of [[4, 'nome', 7], [7, 'pre[cç]o', 10], [10, 'estoque', '$^']]) {
    const beside = output.split(/\r?\n/).some((text) => new RegExp(`\\b${line}\\b`).test(text) && new RegExp(field, 'i').test(text));
    const below = new RegExp(`\\b${line}\\b(?:(?!\\b${next}\\b)[^])*?${field}`, 'i').test(output);
    assert.ok(beside || below, `line ${line} in: ${output}`);
  }
});
test('refused rows do not make the command end with an error', (t) => {
  assert.equal(command(t, MIXED).status, 0);
});
test('when a SKU is repeated the last row stays', async () => {
  const { catalog, rejected } = await load(['A1;Copo;7,50;9', 'B2;Mesa;10,00;1', 'A1;Copo;8,50;4']);
  assert.deepEqual(rejected, []);
  assert.deepEqual([catalog.get('A1').priceCents, catalog.get('A1').stock], [850, 4]);
});
