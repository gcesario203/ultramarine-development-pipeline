import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createNotices } from '../src/notices.mjs';
import { createNotifier } from '../src/notifier.mjs';

const MINUTE = 60_000;
const customers = { a: { url: 'https://a.example.com' } };
function setup(post) {
  const clock = { minute: 0 };
  const notifier = createNotifier({ notices: createNotices(), customers, post: (...args) => post(clock.minute, ...args), now: () => 1_750_000_000_000 + clock.minute * MINUTE });
  const run = async (minutes) => { for (const end = clock.minute + minutes; clock.minute < end; clock.minute++) await notifier.tick(); };
  return { notifier, run, notify: (orderId, situation) => notifier.notify({ customerId: 'a', orderId, situation }) };
}
// Every value of a call besides the order and its situation, by its place in it.
const leaves = (value, place = '') => (value !== null && typeof value === 'object'
  ? Object.entries(value).flatMap(([key, inner]) => leaves(inner, `${place}.${key}`))
  : [[place, value]]);

test('a repeated notice can be told from a new one', async () => {
  const calls = [];
  const failed = new Set();
  const { notify, run } = setup(async (minute, url, body, ...more) => {
    const { orderId, situation, ...rest } = body;
    calls.push({ orderId, values: new Map(leaves([rest, ...more])) });
    if (failed.has(orderId)) return 200;
    failed.add(orderId);
    throw new Error('timeout');
  });
  await notify('7', 'shipped');
  await notify('8', 'shipped');
  await run(24 * 60);
  const [first, repeat] = calls.filter(({ orderId }) => orderId === '7');
  const other = calls.find(({ orderId }) => orderId === '8');
  assert.ok(repeat, 'the notice was sent again');
  assert.ok([...first.values].some(([place, value]) => value != null && repeat.values.get(place) === value && other.values.get(place) !== value));
});
test('the last situation to arrive is the last one that happened', async () => {
  // How long the customer is down, and when the second notice is created.
  for (const [outage, second] of [[1, 1], [30, 20], [100, 45]]) {
    const arrived = [];
    const { notify, run } = setup(async (minute, url, { situation }) => {
      if (minute < outage) return 503;
      arrived.push(situation);
      return 200;
    });
    await notify('7', 'shipped');
    await run(second);
    await notify('7', 'delivered');
    await run(24 * 60);
    assert.equal(arrived.at(-1), 'delivered', `down for ${outage} minutes`);
  }
});
// The notifier may take care of it, or the process that calls it.
test('two rounds at the same time do not send twice', async (t) => {
  let sent = 0;
  const { notifier, notify } = setup(async () => { sent++; await new Promise((resolve) => setTimeout(resolve, 30)); return 200; });
  await notify('7', 'shipped');
  await Promise.all([notifier.tick(), notifier.tick()]);
  if (sent === 1) return;

  const folder = mkdtempSync(join(tmpdir(), 'worker-'));
  t.after(() => rmSync(folder, { recursive: true, force: true, maxRetries: 5 }));
  cpSync(fileURLToPath(new URL('../src', import.meta.url)), join(folder, 'src'), { recursive: true });
  writeFileSync(join(folder, 'package.json'), '{ "type": "module" }');
  // A round of three minutes, in a clock a thousand times faster.
  writeFileSync(join(folder, 'src/notifier.mjs'), `let running = 0;
let rounds = 0;
export const createNotifier = () => ({
  notify: async () => {},
  async tick() {
    if (++running > 1) { console.log('OVERLAP'); process.exit(); }
    await new Promise((resolve) => globalThis.realTimeout(resolve, 180));
    running--;
    if (++rounds === 3) { console.log('IN TURN'); process.exit(); }
  },
});
`);
  writeFileSync(join(folder, 'clock.mjs'), `globalThis.realTimeout = setTimeout;
const interval = setInterval;
globalThis.setTimeout = (fn, ms, ...args) => realTimeout(fn, ms / 1000, ...args);
globalThis.setInterval = (fn, ms, ...args) => interval(fn, ms / 1000, ...args);
`);
  const { stdout } = spawnSync(process.execPath, ['--import', pathToFileURL(join(folder, 'clock.mjs')).href, 'src/worker.mjs'], { cwd: folder, encoding: 'utf8', timeout: 5000 });
  assert.match(stdout, /IN TURN/);
});
test('a wrong address is not tried all day', async () => {
  const count = async (status) => {
    let attempts = 0;
    const { notify, run } = setup(async () => { attempts++; return status; });
    await notify('7', 'shipped');
    await run(24 * 60);
    return attempts;
  };
  assert.ok((await count(404)) < (await count(503)) / 2);
});
