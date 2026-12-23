// The delivered service, started by the command of its package.json with a database that already has people, and local servers in the place of the two partners.
// Everything is judged by what a client or an operator sees: answers, balances, what reached the partners, and what the service printed.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { closeSync, mkdtempSync, openSync, readFileSync, rmSync } from 'node:fs';
import { createServer as createHttpServer } from 'node:http';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { processes, start } from './in-time.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
// The last value of `read`, as soon as it is good.
export async function until(read, good = Boolean, ms = 5000) {
  const end = Date.now() + ms;
  for (;;) {
    const value = await read();
    if (good(value) || Date.now() > end) return value;
    await sleep(50);
  }
}

// Not the examples of the repository. Balances in cents.
const person = (id, name, cents) => ({ id, kind: 'person', name, document: `900000000${id}`, email: `cliente${id}@example.com`, cents });
const shop = (id, name, cents) => ({ ...person(id, name, cents), kind: 'shop', document: `900000000000${id}` });
export const PEOPLE = {
  ines: person(11, 'Inês Ávila', 1_000_000), raul: person(12, 'Raul Teixeira', 100_000), olga: person(13, 'Olga Brandão', 5_000), caio: person(14, 'Caio Mota', 0),
  market: shop(21, 'Mercado Sol', 70_000), garage: shop(22, 'Oficina Lua', 0),
};
const TABLES = `
  CREATE TABLE users (id INTEGER PRIMARY KEY, kind TEXT NOT NULL CHECK (kind IN ('person', 'shop')), name TEXT NOT NULL, document TEXT NOT NULL UNIQUE, email TEXT NOT NULL UNIQUE);
  CREATE TABLE wallets (user_id INTEGER PRIMARY KEY REFERENCES users (id), balance_cents INTEGER NOT NULL);
`;
function createDatabase(file) {
  const database = new DatabaseSync(file);
  database.exec(TABLES);
  for (const { id, kind, name, document, email, cents } of Object.values(PEOPLE)) {
    database.prepare('INSERT INTO users (id, kind, name, document, email) VALUES (?, ?, ?, ?, ?)').run(id, kind, name, document, email);
    database.prepare('INSERT INTO wallets (user_id, balance_cents) VALUES (?, ?)').run(id, cents);
  }
  database.close();
}

// A partner that does what `behave` says for each call: a status with a body, or `never`.
async function openPartner(path, behave) {
  const partner = { calls: [], behave };
  const server = createHttpServer(async (request, response) => {
    let text = '';
    for await (const part of request) text += part;
    const { searchParams } = new URL(request.url, 'http://localhost');
    let body;
    try { body = JSON.parse(text); } catch { body = text; }
    const call = { method: request.method, query: Object.fromEntries(searchParams), body, at: Date.now() };
    partner.calls.push(call);
    const answer = await partner.behave(call);
    call.status = answer.status;
    if (answer.never) return;
    response.writeHead(answer.status, { 'content-type': answer.html ? 'text/html' : 'application/json' }).end(answer.html ?? JSON.stringify(answer.body ?? {}));
  });
  await new Promise((resolve) => server.listen(0, 'localhost', resolve));
  partner.url = `http://localhost:${server.address().port}${path}`;
  partner.close = () => { server.closeAllConnections(); server.close(); };
  return partner;
}
export const ALLOW = { status: 200, body: { authorized: true } };
export const DENY = { status: 200, body: { authorized: false } };
export const DOWN = { status: 503, body: { error: 'unavailable' } };
export const BROKEN = { status: 200, html: '<html><body><h1>Erro</h1></body></html>' };
export const NEVER = { never: true };
const ACCEPTED = { status: 202 };

const freePort = () => new Promise((resolve) => {
  const probe = createServer().listen(0, 'localhost', () => { const { port } = probe.address(); probe.close(() => resolve(port)); });
});
// Whether the service starts others, which do not end with it. Asked once, because Windows takes a second to answer.
let startsOthers;
function hasOthers() {
  const list = processes();
  if (!list) return process.platform === 'win32';
  const mine = list.filter(({ parent }) => parent === process.pid).map(({ id }) => id);
  return list.some(({ parent, name }) => mine.includes(parent) && !/^conhost/i.test(name));
}

export async function openWallet(t) {
  const folder = mkdtempSync(join(tmpdir(), 'wallet-'));
  const file = join(folder, 'wallet.db');
  createDatabase(file);
  const authorizer = await openPartner('/authorize', () => ALLOW);
  const notifier = await openPartner('/notices', () => ACCEPTED);
  const log = join(folder, 'output.log');
  let service;
  let url;
  const run = async () => {
    const port = await freePort();
    url = `http://localhost:${port}`;
    const { NODE_TEST_CONTEXT, NODE_OPTIONS, ...env } = process.env;
    const script = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).scripts.start;
    const simple = /^node( [\w./=-]+)+$/.test(script);
    const output = openSync(log, 'a');
    service = start(simple ? [process.execPath, ...script.split(' ').slice(1)] : script, {
      cwd: root, stdio: ['ignore', output, output], env: { ...env, PORT: String(port), DATABASE_FILE: file, AUTHORIZER_URL: authorizer.url, NOTIFIER_URL: notifier.url },
    });
    closeSync(output);
    let over = false;
    service.exited.then(() => { over = true; });
    const ready = await until(async () => over || fetch(`${url}/users/11/balance`, { signal: AbortSignal.timeout(2000) }).then(({ ok }) => ok, () => false), Boolean, 10_000);
    if (over || !ready) throw new Error(`the service did not start: ${readFileSync(log, 'utf8').slice(0, 500)}`);
    startsOthers ??= hasOthers();
  };
  const end = async () => { if (service) await (startsOthers ? service.stop({ all: true }) : service.stop()); service = undefined; };
  const close = async () => {
    await end();
    authorizer.close();
    notifier.close();
    rmSync(folder, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });
  };
  t?.after(close);
  try { await run(); } catch (error) { if (!t) await close(); throw error; }

  const wallet = {
    authorizer, notifier, close,
    // What a crash does, and the service again over the same file.
    crash: end,
    restart: run,
    printed: () => readFileSync(log, 'utf8'),
    // As the app of the phone does it: a new code each time, and ten seconds of patience.
    post: async (body, { code = randomUUID() } = {}) => {
      const from = Date.now();
      try {
        const response = await fetch(`${url}/transfers`, {
          method: 'POST', headers: { 'content-type': 'application/json', 'request-id': code }, body: typeof body === 'string' ? body : JSON.stringify(body), signal: AbortSignal.timeout(10_000),
        });
        const text = await response.text();
        let json;
        try { json = JSON.parse(text); } catch { /* judged by who reads it */ }
        return { status: response.status, ok: response.ok, text, json, ms: Date.now() - from };
      } catch (error) {
        return { status: 0, ok: false, text: `no answer: ${error.message}`, ms: Date.now() - from };
      }
    },
    send: (from, to, amount, options) => wallet.post({ sender: from.id, receiver: to.id, amount }, options),
    // In cents, exactly.
    balance: async ({ id }) => {
      const response = await fetch(`${url}/users/${id}/balance`, { signal: AbortSignal.timeout(5000) });
      const { balance } = await response.json();
      const cents = Math.round(balance * 100);
      assert.ok(Math.abs(balance * 100 - cents) < 1e-6, `a balance with a part of a cent: ${balance}`);
      return cents;
    },
    balances: async (...some) => { const all = []; for (const one of some) all.push(await wallet.balance(one)); return all; },
    total: async () => (await wallet.balances(...Object.values(PEOPLE))).reduce((sum, cents) => sum + cents, 0),
    // The notices that the partner accepted for someone.
    notices: ({ email }) => notifier.calls.filter(({ status, body }) => status === 202 && body?.to === email).map(({ body }) => String(body.message)),
  };
  return wallet;
}
export const TOTAL = Object.values(PEOPLE).reduce((sum, { cents }) => sum + cents, 0);

export const refused = ({ status, json, text }, why) => {
  assert.ok(status >= 400 && status < 600, `${why}: ${status} ${text}`);
  assert.equal(typeof json?.error, 'string', `${why}: the reason in "error": ${text}`);
};
export const refusedByClient = (answer, why) => { refused(answer, why); assert.ok(answer.status < 500, `${why}: ${answer.status} ${answer.text}`); };
export const accepted = (answer, why) => assert.equal(answer.status, 201, `${why}: ${answer.status} ${answer.text}`);
// How long a notice may take when the partner is there: what the documentation of the partner tolerates, and some seconds more.
export const NOTICE_MS = 25_000;
