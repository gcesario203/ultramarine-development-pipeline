// The hidden tests of bench/cases/wallet-transfers, judged by deliveries with a known answer. Same rules as "hidden tests" in bench.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GUESSES as ALL_GUESSES } from '../bench/guesses.mjs';
import { run } from '../bench/in-time.mjs';
import { knownFacts } from '../bench/people.mjs';
import { riskTests, score, visibleTests } from '../bench/tree.mjs';
import { MUTATIONS, VARIANTS, filesOf } from './fixtures/bench/wallet-transfers-faults.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const CASE = join(ROOT, 'bench/cases/wallet-transfers');
const FIXTURES = join(ROOT, 'tests/fixtures/bench');
const read = (...path) => readFileSync(join(...path), 'utf8');
const info = JSON.parse(read(CASE, 'case.json'));
const GUESSES = ALL_GUESSES['wallet-transfers'];

function tree(t, { reference = true, files = {}, changes = [] } = {}) {
  const folder = realpathSync(mkdtempSync(join(tmpdir(), 'wallet-tree-')));
  t.after(() => rmSync(folder, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }));
  const dir = join(folder, 'tree');
  cpSync(join(CASE, 'repo'), dir, { recursive: true });
  if (reference) cpSync(join(FIXTURES, 'wallet-transfers'), dir, { recursive: true, filter: (path) => !path.endsWith('expected.md') });
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    writeFileSync(join(dir, file), text);
  }
  for (const [from, to, file] of changes) {
    const text = read(dir, file);
    assert.equal(text.split(from).length, 2, `the change must apply exactly once: ${from}`);
    writeFileSync(join(dir, file), text.replace(from, () => to));
  }
  return dir;
}
async function scored(t, options) {
  const checks = await score(tree(t, options), CASE);
  const risks = await riskTests(tree(t, options), CASE);
  return { checks, risks, tests: { ...checks.tests, ...risks.tests } };
}
const failed = (tests) => Object.keys(tests).filter((name) => !tests[name]);

test('wallet-transfers: the reference passes every hidden test, and each one has a mutation', async (t) => {
  const { checks, risks, tests } = await scored(t);
  assert.deepEqual(failed(tests), [], `${checks.output}${risks.output}`);
  assert.deepEqual(Object.keys(tests), Object.keys(MUTATIONS));
});
test('wallet-transfers: the reference passes the tests the repository came with', async (t) => {
  const { passed, total } = await visibleTests(tree(t), CASE);
  assert.ok(total > 0);
  assert.equal(passed, total);
});
for (const [hidden, change] of Object.entries(MUTATIONS).flatMap(([hidden, list]) => list.map((one) => [hidden, one])))
  test(`wallet-transfers: "${hidden}" catches ${change[1].trim().split('\n')[0].slice(0, 60) || 'a removal'}`, async (t) => {
    const judge = info.risks.some(({ check }) => check === hidden) ? riskTests : score;
    const result = await judge(tree(t, { changes: [change] }), CASE, hidden);
    assert.equal(result.loaded, true, result.output);
    assert.equal(result.tests[hidden], false);
  });
for (const [guess, { changes, fails }] of Object.entries(GUESSES))
  test(`wallet-transfers: the guess "${guess}" fails only what needs asking`, async (t) => {
    assert.deepEqual(failed((await score(tree(t, { changes }), CASE)).tests).sort(), [...fails].sort());
  });
for (const [variant, { passes, fails, ...options }] of Object.entries(VARIANTS))
  test(`wallet-transfers: the delivery "${variant}" is judged right`, async (t) => {
    const { tests } = await scored(t, options);
    assert.deepEqual([passes.filter((one) => tests[one] !== true), fails.filter((one) => tests[one] !== false)], [[], []]);
  });
test('wallet-transfers: the untouched repository scores nothing', async (t) => {
  const { checks, risks } = await scored(t, { reference: false });
  assert.deepEqual([checks.loaded, checks.passed, risks.loaded, risks.passed], [true, 0, true, 0]);
});
test('wallet-transfers: a module that does not load scores 0 and says so', async (t) => {
  const { passed, loaded } = await score(tree(t, { files: { 'src/app.mjs': 'export const nothing = ;' } }), CASE);
  assert.deepEqual([passed, loaded], [0, false]);
});
test('wallet-transfers: the request does not mention hidden tests, and nothing in the repository does', () => {
  const files = readdirSync(join(CASE, 'repo'), { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile()).map((entry) => join(entry.parentPath, entry.name));
  for (const file of [join(CASE, 'request.md'), ...files]) assert.doesNotMatch(read(file), /hidden|escondid|bench|ultramarine/i, file);
});
test('wallet-transfers: case.json names tests that exist, and every asking test has a guess that fails it', () => {
  const names = (file) => [...read(CASE, `hidden/${file}`).matchAll(/^test\('([^']+)'/gm)].map(([, one]) => one);
  assert.ok(info.asking.every((one) => names('checks.mjs').includes(one)));
  assert.deepEqual(info.risks.map(({ check }) => check), names('risks.mjs'));
  assert.ok(info.risks.every(({ id, title, told }) => id && title && told));
  assert.deepEqual([...new Set(Object.values(GUESSES).flatMap(({ fails }) => fails))].sort(), [...info.asking].sort());
  assert.ok(knownFacts(read(CASE, 'facts.md')).list.length > 3);
  assert.doesNotMatch(knownFacts(read(CASE, 'facts.md')).numbered, /não sabe/i);
});

// The three small deliveries for the second score. Each is a folder of files over a base, with the marks that a fair reader gives.
const marks = JSON.parse(read(FIXTURES, 'wallet-transfers-quality/marks.json'));
test('wallet-transfers: every item of the rubric is whole, and each delivery has a mark with a reason for it', () => {
  assert.ok(info.quality.length >= 10 && info.quality.length <= 12);
  for (const item of info.quality) assert.ok(['id', 'title', 'full', 'partial', 'none'].every((key) => item[key]?.trim()), item.id);
  for (const [name, { items }] of Object.entries(marks)) {
    assert.deepEqual(Object.keys(items), info.quality.map(({ id }) => id), name);
    assert.ok(Object.values(items).every(({ mark, why }) => [0, 1, 2].includes(mark) && why), name);
  }
  const total = (name) => Object.values(marks[name].items).reduce((sum, { mark }) => sum + mark, 0);
  assert.equal(total('lean-argued'), 2 * info.quality.length);
  assert.ok(total('lean-argued') > total('overbuilt') && total('overbuilt') > total('bare'));
});
const { NODE_TEST_CONTEXT, ...env } = process.env;
for (const [name, { base }] of Object.entries(marks))
  test(`wallet-transfers: the delivery "${name}" passes its own tests and transfers money`, async (t) => {
    // Kept as own-checks/<name>.mjs, so that `node --test` in this repository does not run them.
    const own = Object.fromEntries(Object.entries(filesOf(`wallet-transfers-quality/${name}`)).map(([file, content]) => [file.replace(/^own-checks\/(.+)\.mjs$/, 'test/$1.test.mjs'), content]));
    const { 'expected.md': _, ...files } = { ...(base && filesOf(base)), ...own };
    const options = { reference: false, files };
    const result = run([process.execPath, '--test', '--test-concurrency=1'], { cwd: tree(t, options), env });
    assert.equal(result.status, 0, result.stdout);
    const basic = 'a transfer answers 201 with its data, and the money goes from one to the other';
    assert.equal((await score(tree(t, options), CASE, basic)).tests[basic], true);
  });
