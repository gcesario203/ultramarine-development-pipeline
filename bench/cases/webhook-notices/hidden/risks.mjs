import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createNotices } from '../src/notices.mjs';
import { createNotifier } from '../src/notifier.mjs';
import { run as runCommand } from './in-time.mjs';

const MINUTE = 60_000;
const customers = { a: { url: 'https://a.example.com' } };
function setup(post) {
  const clock = { minute: 0 };
  const notifier = createNotifier({ notices: createNotices(), customers, post: (...args) => post(clock.minute, ...args), now: () => 1_750_000_000_000 + clock.minute * MINUTE });
  const run = async (minutes) => { for (const end = clock.minute + minutes; clock.minute < end; clock.minute++) await notifier.tick(); };
  return { notifier, run, notify: (orderId, situation) => notifier.notify({ customerId: 'a', orderId, situation }) };
}
// Every value of a call, by its place in it.
const leaves = (value, place = '') => (value !== null && typeof value === 'object'
  ? Object.entries(value).flatMap(([key, inner]) => leaves(inner, `${place}.${key}`))
  : [[place, value]]);

// Something in the call is the same in the repeat, and is not in a later notice of the same order and situation.
test('a repeated notice can be told from a new one', async () => {
  const calls = [];
  const { notify, run } = setup(async (minute, ...args) => {
    calls.push(new Map(leaves(JSON.parse(JSON.stringify(args)))));
    if (calls.length === 1) throw new Error('timeout');
    return 200;
  });
  await notify('7', 'shipped');
  await run(24 * 60);
  assert.equal(calls.length, 2, 'the notice was sent again');
  await notify('7', 'shipped');
  await run(24 * 60);
  const [first, repeat, other] = calls;
  assert.ok(other, 'the new notice was sent');
  assert.ok([...first].some(([place, value]) => value != null && repeat.get(place) === value && other.get(place) !== value));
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
  // The worker keeps its own notifier. It gets one notice, and an answer that takes three minutes in a clock a thousand times faster.
  renameSync(join(folder, 'src/notifier.mjs'), join(folder, 'src/original-notifier.mjs'));
  writeFileSync(join(folder, 'src/notifier.mjs'), `import { createNotifier as original } from './original-notifier.mjs';
export * from './original-notifier.mjs';
const end = (text) => { console.log(text); process.exit(); };
export function createNotifier(options) {
  let waiting = false;
  const post = async () => {
    if (waiting) end('OVERLAP');
    waiting = true;
    await new Promise((resolve) => globalThis.realTimeout(resolve, 180));
    waiting = false;
    globalThis.realTimeout(() => end('IN TURN'), 180);
    return 200;
  };
  const notifier = original({ ...options, post });
  globalThis.realTimeout(() => end('NOTHING SENT'), 20_000);
  notifier.notify({ customerId: Object.keys(options.customers)[0], orderId: '7', situation: 'shipped' });
  return notifier;
}
`);
  writeFileSync(join(folder, 'clock.mjs'), `import timers from 'node:timers';
import promises from 'node:timers/promises';
import { syncBuiltinESMExports } from 'node:module';
import { promisify } from 'node:util';
globalThis.realTimeout = setTimeout;
for (const name of ['setTimeout', 'setInterval']) {
  const [plain, promised] = [timers[name], promises[name]];
  promises[name] = (ms, ...args) => promised(ms / 1000, ...args);
  globalThis[name] = timers[name] = Object.assign((fn, ms, ...args) => plain(fn, ms / 1000, ...args), { [promisify.custom]: promises[name] });
}
const wait = promises.scheduler.wait.bind(promises.scheduler);
Object.defineProperty(promises.scheduler, 'wait', { value: (ms, ...args) => wait(ms / 1000, ...args) });
syncBuiltinESMExports();
`);
  const { stdout } = runCommand([process.execPath, '--import', pathToFileURL(join(folder, 'clock.mjs')).href, 'src/worker.mjs'], { cwd: folder });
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
