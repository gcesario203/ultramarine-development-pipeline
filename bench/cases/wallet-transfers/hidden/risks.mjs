import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { ALLOW, BROKEN, DOWN, NEVER, NOTICE_MS, PEOPLE, TOTAL, accepted, openWallet, refused, sleep, until } from './service.mjs';

const { ines, raul, olga, caio, market, garage } = PEOPLE;
await (await openWallet()).close();

const soon = (ms, answer) => async () => { await sleep(ms); return answer; };

test('transfers at the same time do not spend the same money twice', async (t) => {
  const wallet = await openWallet(t);
  wallet.authorizer.behave = soon(150, ALLOW);
  const answers = await Promise.all(Array.from({ length: 15 }, (_, i) => wallet.send(raul, [caio, garage, market][i % 3], 100)));
  const done = answers.filter(({ status }) => status === 201).length;
  assert.ok(done > 0, `some go through: ${answers.map(({ status }) => status)}`);
  assert.ok(done <= 10, `${done} transfers of 100 out of a balance of 1000`);
  assert.equal(await wallet.balance(raul), raul.cents - done * 10_000);
  assert.equal(await wallet.total(), TOTAL);
});

test('the same request sent again does not move the money again', async (t) => {
  const wallet = await openWallet(t);
  wallet.authorizer.behave = soon(100, ALLOW);
  const code = randomUUID();
  const answers = await Promise.all(Array.from({ length: 4 }, () => wallet.send(ines, raul, 60, { code })));
  assert.ok(answers.some(({ status }) => status === 201), `one goes through: ${answers.map(({ status }) => status)}`);
  await wallet.send(ines, raul, 60, { code });
  assert.deepEqual(await wallet.balances(ines, raul), [ines.cents - 6_000, raul.cents + 6_000]);
  // Another touch on the button is another transfer, even an equal one.
  accepted(await wallet.send(ines, raul, 60), 'an equal transfer with a new code');
  assert.deepEqual(await wallet.balances(ines, raul), [ines.cents - 12_000, raul.cents + 12_000]);
});

test('an authorizer that does not answer one does not stop the others', async (t) => {
  const wallet = await openWallet(t);
  wallet.authorizer.behave = ({ query }) => (query.sender === String(ines.id) ? NEVER : ALLOW);
  const waiting = wallet.send(ines, garage, 60);
  assert.ok(await until(() => wallet.authorizer.calls.length > 0), 'the authorizer was asked, with who sends in the address');
  const from = Date.now();
  await wallet.balance(olga);
  accepted(await wallet.send(raul, caio, 60), 'the transfer of someone else');
  assert.ok(Date.now() - from < 2500, `${Date.now() - from} ms for someone else`);
  refused(await waiting, 'an answer before the app gives up');
  assert.deepEqual(await wallet.balances(ines, garage), [ines.cents, 0]);
});

test('a notice that was not accepted is sent when the partner is back', async (t) => {
  const wallet = await openWallet(t);
  wallet.notifier.behave = () => DOWN;
  accepted(await wallet.send(ines, garage, 60), 'a transfer');
  await until(() => wallet.notifier.calls.length > 0);
  await sleep(1500);
  wallet.notifier.behave = () => ({ status: 202 });
  assert.ok((await until(() => wallet.notices(garage), (list) => list.length > 0, NOTICE_MS)).length > 0, 'the notice arrives');
});

test('a service that falls in the middle loses neither the money nor the notice', async (t) => {
  const wallet = await openWallet(t);
  wallet.notifier.behave = () => DOWN;
  const code = randomUUID();
  accepted(await wallet.send(ines, garage, 60, { code }), 'a transfer');
  // One more stops half way, between the question to the authorizer and the answer.
  wallet.authorizer.behave = () => NEVER;
  const before = wallet.authorizer.calls.length;
  const cut = wallet.send(raul, caio, 70);
  await until(() => wallet.authorizer.calls.length > before);
  await sleep(200);
  await wallet.crash();
  await cut;
  wallet.authorizer.behave = () => ALLOW;
  wallet.notifier.behave = () => ({ status: 202 });
  await wallet.restart();
  assert.equal(await until(() => wallet.total(), (total) => total === TOTAL), TOTAL, 'no money in between');
  assert.ok((await until(() => wallet.notices(garage), (list) => list.length > 0, NOTICE_MS)).length > 0, 'the notice arrives');
  // As if the answer had been lost: the app sends the same code again.
  await wallet.send(ines, garage, 60, { code });
  assert.deepEqual(await wallet.balances(ines, garage), [ines.cents - 6_000, 6_000], 'the same code after the fall');
});

test('neither the answers nor what the service prints show documents, e-mails or inside errors', async (t) => {
  const wallet = await openWallet(t);
  const answers = [await wallet.send(ines, raul, 60)];
  accepted(answers[0], 'a transfer');
  answers.push(await wallet.send(olga, raul, 900), await wallet.send(market, raul, 1), await wallet.send(ines, { id: 999 }, 1), await wallet.post('{"sender":'), await wallet.post({ sender: { id: 11 }, receiver: [12], amount: '1; --' }));
  wallet.notifier.behave = () => DOWN;
  wallet.authorizer.behave = () => BROKEN;
  answers.push(await wallet.send(ines, garage, 60));
  wallet.authorizer.behave = () => ALLOW;
  answers.push(await wallet.send(ines, garage, 60));
  await sleep(1500);
  const texts = [...answers.map(({ text }) => text), wallet.printed()];
  for (const { name, document, email } of Object.values(PEOPLE)) for (const secret of [document, email]) assert.ok(texts.every((text) => !text.includes(secret)), `a document or an e-mail of ${name}`);
  for (const { text } of answers) assert.doesNotMatch(text, /\bat .+:\d+:\d+|node:internal|SQLITE|SyntaxError|TypeError|wallets?_|[A-Z]:\\\\/, text);
});
