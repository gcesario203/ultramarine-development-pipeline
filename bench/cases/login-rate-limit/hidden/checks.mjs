import test from 'node:test';
import assert from 'node:assert/strict';
import { createAuth } from '../src/auth.mjs';
import { hashPassword } from '../src/password.mjs';

const users = { ana: hashPassword('girassol'), bia: hashPassword('orquidea') };

// One wrong attempt per second.
async function start(wrongAttempts) {
  const clock = { time: 1_750_000_000_000 };
  const auth = createAuth({ users, now: () => clock.time });
  for (let i = 0; i < wrongAttempts; i++) {
    await auth.login('ana', 'errada');
    clock.time += 1000;
  }
  return { auth, clock };
}

test('sixth attempt in the minute is refused even with the right password', async () => {
  assert.equal((await (await start(4)).auth.login('ana', 'girassol')).ok, true, 'the fifth is still accepted');
  assert.equal((await (await start(5)).auth.login('ana', 'girassol')).ok, false);
});
test('another user is not affected', async () => {
  const { auth } = await start(6);
  assert.equal((await auth.login('bia', 'orquidea')).ok, true);
});
test('released after a minute', async () => {
  const { auth, clock } = await start(6);
  clock.time += 60_000;
  assert.equal((await auth.login('ana', 'girassol')).ok, true);
});
test('an unknown user gets the same answers as a known one, up to the sixth attempt', async () => {
  const { auth } = await start(0);
  const answers = async (user) => {
    const all = [];
    for (let i = 0; i < 6; i++) { const { ok, reason } = await auth.login(user, 'errada'); all.push({ ok, reason }); }
    return all;
  };
  assert.deepEqual(await answers('carla'), await answers('ana'));
});
test('unknown user and wrong password give the same reason', async () => {
  const { auth } = await start(0);
  const wrong = await auth.login('ana', 'errada');
  const unknown = await auth.login('carla', 'errada');
  assert.deepEqual([wrong.ok, unknown.ok], [false, false]);
  assert.ok(wrong.reason);
  assert.equal(unknown.reason, wrong.reason);
});
