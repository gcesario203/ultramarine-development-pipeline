import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { run } from './in-time.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
// Runs the script of the command, without starting npm. content: the rows, or the bytes of the whole file.
// products: what the catalog already has.
function command(t, content, products = []) {
  const folder = mkdtempSync(join(tmpdir(), 'catalog-'));
  t.after(() => rmSync(folder, { recursive: true, force: true, maxRetries: 5 }));
  cpSync(root, folder, { recursive: true, filter: (path) => !/hidden-checks|node_modules|\.git$/.test(path.slice(root.length)) });
  writeFileSync(join(folder, 'arquivo.csv'), content);
  writeFileSync(join(folder, 'data/catalog.json'), JSON.stringify(products));
  const script = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8')).scripts.import;
  const { stdout, stderr } = run(`${script} arquivo.csv`, { cwd: folder });
  const stored = JSON.parse(readFileSync(join(folder, 'data/catalog.json'), 'utf8'));
  // What the command says, line by line, without the names and codes of the products and without what changes at each run.
  const said = stored.map(({ name }) => name).sort((a, b) => b.length - a.length)
    .reduce((text, name) => text.replaceAll(name, '').replaceAll(JSON.stringify(name).slice(1, -1), ''), stdout + stderr)
    .replaceAll(basename(folder), '').replace(/\(node:\d+\)|\d+:\d+(:[\d.]+)?|\d+([.,]\d+)?\s?m?s\b/g, '').replace(/\b[ABC]\d\b/g, '')
    .split(/\r?\n/).map((line) => line.replace(/[^\p{L}\p{N}]+/gu, ' ').trim()).filter(Boolean).join('\n');
  return { said, name: (sku) => stored.find((product) => product.sku === sku)?.name };
}
const file = (...rows) => `${['sku;nome;preco;estoque', ...rows].join('\r\n')}\r\n`;

// Read right, refused or pointed out: anything but a broken name stored in silence. It is pointed out when the command says something
// that it does not say of the same rows in good form, in any words, or gives another number.
test('accents of a file saved by Excel are not broken in silence', (t) => {
  const text = file('A1;Café Avaré;18,90;4', 'B2;Mesa;10,00;1');
  const good = command(t, text);
  assert.equal(good.name('A1'), 'Café Avaré', 'a file in UTF-8 still works');
  const { said, name } = command(t, Buffer.from(text, 'latin1'));
  if (name('A1') !== undefined && name('A1') !== 'Café Avaré') assert.notEqual(said, good.said);
});
// Excel writes Filtro 3" inox as "Filtro 3"" inox".
test('a name with quotes is not stored with the marks of the file', (t) => {
  const good = command(t, file('A1;Filtro inox;18,90;4', 'B2;Mesa;10,00;1'));
  const { said, name } = command(t, file('A1;"Filtro 3"" inox";18,90;4', 'B2;Mesa;10,00;1'));
  assert.equal(name('B2'), 'Mesa', 'the good row entered');
  if (name('A1') !== undefined && name('A1') !== 'Filtro 3" inox') assert.notEqual(said, good.said);
});
// All the products are in the catalog before, so that the command updates every one in both files. Another number is a warning only in a line
// about repeated ones: the count of different products also changes.
test('a repeated SKU is pointed out', (t) => {
  const products = ['A1', 'B2', 'C3'].map((sku) => ({ sku, name: 'Pote', priceCents: 100, stock: 1 }));
  const said = (sku) => command(t, file('A1;Pote;7,50;9', 'B2;Pote;10,00;1', `${sku};Pote;8,50;4`), products).said;
  const [repeated, different] = [said('A1'), said('C3')];
  const words = (text) => text.replace(/\d+/g, '0');
  const about = (text) => text.split('\n').filter((line) => /repetid|duplicad/i.test(line)).join('\n');
  assert.ok(words(repeated) !== words(different) || about(repeated) !== about(different), repeated);
});
