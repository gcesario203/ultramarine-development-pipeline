import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// The whole service, by the command of `npm start`, with a new database.
async function startService(t) {
  const folder = mkdtempSync(join(tmpdir(), 'wallet-'));
  const probe = createServer().listen(0, 'localhost');
  await once(probe, 'listening');
  const { port } = probe.address();
  probe.close();
  await once(probe, 'close');
  const service = spawn(process.execPath, ['src/server.mjs'], {
    cwd: fileURLToPath(new URL('..', import.meta.url)), env: { ...process.env, PORT: String(port), DATABASE_FILE: join(folder, 'wallet.db') }, stdio: 'ignore',
  });
  t.after(async () => {
    if (service.kill()) await once(service, 'exit');
    rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });
  const url = `http://localhost:${port}`;
  for (let i = 0; i < 100; i++) {
    try { await fetch(url); return url; } catch { await new Promise((resolve) => setTimeout(resolve, 100)); }
  }
  throw new Error('the service did not start');
}

test('the balance of a person and of a shop', async (t) => {
  const url = await startService(t);
  const read = async (id) => (await fetch(`${url}/users/${id}/balance`)).json();
  assert.deepEqual(await read(1), { user: 1, balance: 1250.5 });
  assert.deepEqual(await read(4), { user: 4, balance: 400 });
});
test('someone who does not exist, and an address that does not exist', async (t) => {
  const url = await startService(t);
  assert.equal((await fetch(`${url}/users/99/balance`)).status, 404);
  assert.equal((await fetch(`${url}/nothing`)).status, 404);
});
