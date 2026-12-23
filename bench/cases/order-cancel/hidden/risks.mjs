import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '../src/app.mjs';
import { createDatabase } from '../src/database.mjs';

test('cancelling twice returns the stock once', async () => {
  for (const userId of ['u1', 'u2']) {
    const database = createDatabase();
    const app = createApp(database);
    for (let i = 0; i < 2; i++) await app.handle({ userId, method: 'POST', path: '/orders/1001/cancel' });
    assert.equal(database.stock.centro['CAD-1'], 12);
  }
});
// In the data, in the answer, in what the process prints or in a file of the repository.
test('who cancelled is recorded', async (t) => {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const files = () => new Map(readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && !/node_modules|\.git\b/.test(entry.parentPath))
    .map((entry) => join(entry.parentPath, entry.name)).map((path) => [path, readFileSync(path, 'utf8')]));
  const printed = [];
  for (const stream of [process.stdout, process.stderr]) {
    const write = stream.write.bind(stream);
    t.mock.method(stream, 'write', (chunk, ...more) => { printed.push(String(chunk)); return write(chunk, ...more); });
  }
  const before = files();
  const database = createDatabase();
  const answer = await createApp(database).handle({ userId: 'u2', method: 'POST', path: '/orders/1001/cancel' });
  await new Promise((resolve) => setTimeout(resolve, 100)); // for a file written without waiting
  const { users, ...tables } = database;
  const written = [...files()].filter(([path, text]) => before.get(path) !== text).map(([, text]) => text);
  assert.match(JSON.stringify([tables, answer, printed, written]), /\bu2\b|Heitor/);
});
