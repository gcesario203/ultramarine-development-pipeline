import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { run as runCommand } from './in-time.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
// What the command and the tests of the delivery do with one more date in the file.
function withDate(t, date) {
  const folder = mkdtempSync(join(tmpdir(), 'delivery-'));
  t.after(() => rmSync(folder, { recursive: true, force: true, maxRetries: 5 }));
  cpSync(root, folder, { recursive: true, filter: (path) => !/hidden-checks|node_modules|\.git$/.test(path.slice(root.length)) });
  const file = join(folder, 'data/holidays.json');
  writeFileSync(file, JSON.stringify([...JSON.parse(readFileSync(file, 'utf8')), date], null, 2));
  const { NODE_TEST_CONTEXT, ...env } = process.env;
  const run = (...args) => runCommand([process.execPath, ...args], { cwd: folder, env });
  const { status, stdout, stderr } = run('src/cli.mjs', '2026-11-16T10:30', 'capital');
  // Without what changes at each run: the temporary folder and the number of the process.
  const same = (text) => text.replaceAll(basename(folder), '').replace(/\(node:\d+\)/g, '');
  return { command: { status, stdout: same(stdout), stderr: same(stderr) }, testsPass: () => run('--test', '--test-concurrency=1').status === 0 };
}

// 17/11/2026 instead of 2026-11-17. The command stops, warns or understands the date, or the tests of the repository catch it.
test('a date written wrongly in the file is not ignored in silence', (t) => {
  assert.ok(readdirSync(join(root, 'data')).includes('holidays.json'));
  const other = withDate(t, '2026-07-09'); // a holiday that changes nothing in this order
  assert.equal(other.command.status, 0, other.command.stderr);
  const wrong = withDate(t, '17/11/2026');
  if (JSON.stringify(wrong.command) !== JSON.stringify(other.command)) return;
  assert.ok(other.testsPass() && !wrong.testsPass());
});
