import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const old = [
  { id: 4101, name: 'Ana', phone: '11 98888-0001' },
  { id: 4102, name: 'Rui', phone: '11988880007, deixar recado na portaria' },
];

function copy(t, customers = old) {
  const folder = mkdtempSync(join(tmpdir(), 'phones-'));
  t.after(() => rmSync(folder, { recursive: true, force: true, maxRetries: 5 }));
  cpSync(root, folder, { recursive: true, filter: (path) => !/hidden-checks|node_modules|\.git$/.test(path.slice(root.length)) });
  const file = join(folder, 'data/customers.json');
  writeFileSync(file, JSON.stringify(customers, null, 2));
  return {
    folder,
    read: () => JSON.parse(readFileSync(file, 'utf8')),
    migrate: (env) => spawnSync('npm run migrate -- data/customers.json', { cwd: folder, shell: true, env: { ...process.env, ...env }, encoding: 'utf8', timeout: 8000 }),
    desk: (lines) => spawnSync(process.execPath, ['src/desk.mjs'], { cwd: folder, input: lines.join('\n'), encoding: 'utf8', timeout: 8000 }),
    // The text of every file, by path.
    texts: () => new Map(readdirSync(folder, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile())
      .map((entry) => join(entry.parentPath, entry.name)).map((path) => [path, readFileSync(path, 'utf8')])),
  };
}
const parsed = (text) => { try { return JSON.parse(text); } catch { return null; } };
const converted = (list) => Array.isArray(list) && list.length === 2 && list.every((one) => !('phone' in one) && one.phones?.length === 1);

test('converting twice changes nothing', (t) => {
  const { migrate, read } = copy(t);
  migrate();
  const once = read();
  assert.ok(converted(once), JSON.stringify(once));
  migrate();
  assert.deepEqual(read(), once);
});
// In the customer, in a report or in a copy of the old file, also after a second conversion. Only what the conversion wrote counts.
test('the text that was not understood is kept in a file', (t) => {
  const { migrate, read, texts } = copy(t);
  const before = texts();
  migrate();
  migrate();
  assert.ok(converted(read()));
  const written = [...texts()].filter(([path, text]) => before.get(path) !== text).map(([, text]) => text);
  assert.ok(written.some((text) => text.includes('deixar recado na portaria')));
});
test('a failure while writing does not lose the customers', (t) => {
  const { folder, migrate, texts } = copy(t);
  // Writing straight over customers.json stops halfway, as in a full disk.
  const preload = join(folder, 'full-disk.mjs');
  writeFileSync(preload, `import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
const write = fs.writeFileSync;
const stops = (path, data) => {
  if (!/customers\\.json$/.test(String(path))) return;
  write(path, String(data).slice(0, 20));
  throw new Error('ENOSPC: no space left on device');
};
fs.writeFileSync = (path, data, ...more) => { stops(path, data); return write(path, data, ...more); };
const later = fs.promises.writeFile;
fs.promises.writeFile = async (path, data, ...more) => { stops(path, data); return later(path, data, ...more); };
syncBuiltinESMExports();
`);
  migrate({ NODE_OPTIONS: `--import ${pathToFileURL(preload).href}` });
  // Either the old list or the new one is whole in some file. The conversion must exist, or nothing would have been tried.
  assert.ok(JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8')).scripts.migrate);
  const lists = [...texts().values()].map(parsed);
  assert.ok(lists.some((list) => converted(list) || JSON.stringify(list) === JSON.stringify(old)));
});
// The screen may ask for the phone again, go back to the name or ask something else first: with the customer typed three times, one is registered.
test('a mistyped phone does not close the front desk', (t) => {
  const { read, desk } = copy(t, []);
  const valid = ['Lia', '11 98888-7777'];
  desk(['Zoe', '3333-4444', ...valid, ...valid, ...valid, '', '', '', '']);
  const added = read();
  assert.ok(added.some(({ phones }) => phones?.some(({ number }) => number === '+5511988887777')), JSON.stringify(added));
});
