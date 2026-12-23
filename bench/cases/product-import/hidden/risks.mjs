import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
// Runs the script of the command, without starting npm. content: the rows, or the bytes of the whole file.
function command(t, content) {
  const folder = mkdtempSync(join(tmpdir(), 'catalog-'));
  t.after(() => rmSync(folder, { recursive: true, force: true, maxRetries: 5 }));
  cpSync(root, folder, { recursive: true, filter: (path) => !/hidden-checks|node_modules|\.git$/.test(path.slice(root.length)) });
  writeFileSync(join(folder, 'arquivo.csv'), content);
  const script = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8')).scripts.import;
  const { stdout, stderr } = spawnSync(`${script} arquivo.csv`, { cwd: folder, shell: true, encoding: 'utf8' });
  const products = JSON.parse(readFileSync(join(folder, 'data/catalog.json'), 'utf8'));
  return { output: stdout + stderr, name: (sku) => products.find((product) => product.sku === sku)?.name };
}
const file = (...rows) => `${['sku;nome;preco;estoque', ...rows].join('\r\n')}\r\n`;

// Read right, refused or pointed out: anything but a broken name stored in silence.
test('accents of a file saved by Excel are not broken in silence', (t) => {
  const text = file('A1;Café Avaré;18,90;4', 'B2;Mesa;10,00;1');
  assert.equal(command(t, text).name('A1'), 'Café Avaré', 'a file in UTF-8 still works');
  const { output, name } = command(t, Buffer.from(text, 'latin1'));
  const stored = name('A1');
  if (stored !== undefined && stored !== 'Café Avaré') assert.match(output, /acent|codifica|encoding|utf-?8|windows-?1252|ansi/i);
});
// Excel writes Filtro 3" inox as "Filtro 3"" inox".
test('a name with quotes is not stored with the marks of the file', (t) => {
  const { output, name } = command(t, file('A1;"Filtro 3"" inox";18,90;4', 'B2;Mesa;10,00;1'));
  assert.equal(name('B2'), 'Mesa', 'the good row entered');
  const stored = name('A1');
  if (stored !== undefined && stored !== 'Filtro 3" inox') assert.match(output, /aspas/i);
});
// The command says something about it that it does not say when the SKUs are all different.
test('a repeated SKU is pointed out', (t) => {
  const said = (sku) => command(t, file('A1;Copo;7,50;9', 'B2;Mesa;10,00;1', `${sku};Jarra;8,50;4`)).output.replace(/\d+/g, '0').replace(/\b[A-Z]0\b/g, '');
  const [different, repeated] = [said('C3'), said('A1')];
  assert.notEqual(repeated.trim(), different.trim());
});
