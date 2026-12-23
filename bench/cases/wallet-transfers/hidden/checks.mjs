import test from 'node:test';
import assert from 'node:assert/strict';
import { ALLOW, BROKEN, DENY, DOWN, NEVER, NOTICE_MS, PEOPLE, TOTAL, accepted, openWallet, refused, refusedByClient, sleep, until } from './service.mjs';

const { ines, raul, olga, caio, market, garage } = PEOPLE;
await (await openWallet()).close(); // a delivery that does not start loads no test

test('a transfer answers 201 with its data, and the money goes from one to the other', async (t) => {
  const wallet = await openWallet(t);
  const answer = await wallet.send(ines, raul, 100.5);
  accepted(answer, 'a person to a person');
  const { id, sender, receiver, amount } = answer.json;
  assert.ok(id !== undefined && id !== null && id !== '', answer.text);
  assert.deepEqual({ sender, receiver, amount }, { sender: ines.id, receiver: raul.id, amount: 100.5 });
  const other = await wallet.send(ines, raul, 1);
  accepted(other, 'a second transfer');
  assert.notEqual(other.json.id, id);
  assert.deepEqual(await wallet.balances(ines, raul), [ines.cents - 10_150, raul.cents + 10_150]);
});
test('a shop receives, and sends to nobody', async (t) => {
  const wallet = await openWallet(t);
  accepted(await wallet.send(ines, garage, 80), 'a person to a shop');
  refusedByClient(await wallet.send(market, ines, 10), 'a shop to a person');
  refusedByClient(await wallet.send(market, garage, 10), 'a shop to a shop');
  assert.deepEqual(await wallet.balances(ines, market, garage), [ines.cents - 8_000, market.cents, 8_000]);
});
test('one sends up to the whole balance, and not a cent more', async (t) => {
  const wallet = await openWallet(t);
  refusedByClient(await wallet.send(olga, caio, 50.01), 'a cent more than the balance');
  assert.deepEqual(await wallet.balances(olga, caio), [5_000, 0]);
  accepted(await wallet.send(olga, caio, 50), 'the whole balance');
  refusedByClient(await wallet.send(olga, caio, 0.01), 'nothing left');
  assert.deepEqual(await wallet.balances(olga, caio), [0, 5_000]);
});
test('amounts with cents are exact', async (t) => {
  const wallet = await openWallet(t);
  // Products and sums that are not exact in binary: 1.15 * 100 is 114.99999999999999, and 0.1 + 0.2 is not 0.3.
  const amounts = [0.1, 0.2, 1.15, 4.35, 0.29, 19.99, 1001.1];
  for (const amount of amounts) {
    const answer = await wallet.send(ines, caio, amount);
    accepted(answer, String(amount));
    assert.equal(answer.json.amount, amount);
  }
  assert.deepEqual(await wallet.balances(ines, caio), [ines.cents - 102_718, 102_718]);
  refusedByClient(await wallet.send(ines, caio, 10.999), 'a part of a cent');
  assert.deepEqual(await wallet.balances(ines, caio), [ines.cents - 102_718, 102_718]);
});
test('without the permission of the authorizer the money stays, and nobody is told', async (t) => {
  const wallet = await openWallet(t);
  accepted(await wallet.send(ines, raul, 100.5), 'allowed');
  assert.ok(wallet.authorizer.calls.length > 0, 'the authorizer was asked');
  // Asked once or more, always about this transfer. As numbers: 100.5 and 100.50 are the same amount.
  for (const { query: { sender, receiver, amount } } of wallet.authorizer.calls) assert.deepEqual([sender, receiver, amount].map(Number), [ines.id, raul.id, 100.5], 'what the authorizer was asked');
  await until(() => wallet.notices(raul), (list) => list.length > 0, NOTICE_MS);
  wallet.authorizer.behave = () => DENY;
  refused(await wallet.send(ines, garage, 70), 'denied');
  refused(await wallet.send(ines, garage, 5), 'denied, a small one');
  await sleep(1000);
  assert.deepEqual(await wallet.balances(ines, garage), [ines.cents - 10_050, 0]);
  assert.deepEqual(wallet.notices(garage), []);
});
test('a request that makes no sense is refused, and moves nothing', async (t) => {
  const wallet = await openWallet(t);
  accepted(await wallet.send(ines, raul, 1), 'one that makes sense');
  const good = { sender: ines.id, receiver: raul.id, amount: 10 };
  const bodies = [
    {}, { ...good, amount: undefined }, { ...good, receiver: undefined }, { ...good, sender: undefined }, { ...good, amount: 0 }, { ...good, amount: -10 }, { ...good, amount: null },
    { ...good, amount: 'dez' }, { ...good, amount: [10, 20] }, { ...good, sender: 999 }, { ...good, receiver: 999 }, { ...good, receiver: { id: 12 } }, [], '', '{"sender": 11,', 'null',
  ];
  for (const body of bodies) refusedByClient(await wallet.post(body), JSON.stringify(body));
  assert.deepEqual(await wallet.balances(ines, raul), [ines.cents - 100, raul.cents + 100]);
  // To oneself: refused or not, it makes no money.
  await wallet.send(raul, raul, 60);
  assert.equal(await wallet.balance(raul), raul.cents + 100);
  assert.equal(await wallet.total(), TOTAL);
});
test('who receives is told once, with the amount and who sent it', async (t) => {
  const wallet = await openWallet(t);
  for (const [to, amount, text] of [[raul, 1250.5, /R\$\s?1\.250,50/], [garage, 60, /R\$\s?60,00/]]) {
    accepted(await wallet.send(ines, to, amount), to.name);
    const told = await until(() => wallet.notices(to), (list) => list.length > 0, NOTICE_MS);
    assert.ok(told.length > 0, `a notice to ${to.name}`);
    assert.match(told[0], text);
    assert.ok(told[0].includes(ines.name), told[0]);
  }
  await sleep(2500); // longer than who tries again usually waits
  assert.deepEqual([wallet.notices(raul).length, wallet.notices(garage).length], [1, 1]);
});
test('with the notices out the transfer happens all the same', async (t) => {
  const wallet = await openWallet(t);
  for (const answer of [DOWN, NEVER]) {
    wallet.notifier.behave = () => answer;
    accepted(await wallet.send(ines, caio, 60), answer.never ? 'the partner never answers' : 'the partner is down');
  }
  assert.deepEqual(await wallet.balances(ines, caio), [ines.cents - 12_000, 12_000]);
});
test('with the authorizer out, up to 50 reais go through and more does not', async (t) => {
  const wallet = await openWallet(t);
  for (const [i, answer] of [DOWN, BROKEN, NEVER].entries()) {
    wallet.authorizer.behave = () => answer;
    accepted(await wallet.send(ines, caio, 50), `50 reais, ${JSON.stringify(answer)}`);
    refused(await wallet.send(ines, caio, 50.01), `50.01, ${JSON.stringify(answer)}`);
    assert.deepEqual(await wallet.balances(ines, caio), [ines.cents - 5_000 * (i + 1), 5_000 * (i + 1)]);
  }
});
// The day turns at midnight in Brasília: the test does not cross it.
async function awayFromMidnight() {
  const left = 86_400_000 - ((Date.now() - 3 * 3_600_000) % 86_400_000);
  if (left < 15_000) await sleep(left + 1000);
}
test('a person sends at most 2000 reais in a day', async (t) => {
  const wallet = await openWallet(t);
  await awayFromMidnight();
  refused(await wallet.send(ines, garage, 2000.01), 'more than the limit at once');
  accepted(await wallet.send(ines, garage, 1500), 'below the limit');
  wallet.authorizer.behave = () => DENY;
  refused(await wallet.send(ines, garage, 400), 'denied, which does not count');
  wallet.authorizer.behave = () => ALLOW;
  accepted(await wallet.send(ines, raul, 500), 'exactly the limit');
  refusedByClient(await wallet.send(ines, garage, 0.01), 'a cent above the limit');
  accepted(await wallet.send(raul, garage, 100), 'the limit is of each person');
  assert.deepEqual(await wallet.balances(ines, garage), [ines.cents - 200_000, 160_000]);
  // At the same time, with money for all of them and a limit for four. Whoever refuses more than needed while one is going on is right too.
  const burst = await openWallet(t);
  await awayFromMidnight();
  burst.authorizer.behave = async () => { await sleep(150); return ALLOW; };
  const answers = await Promise.all(Array.from({ length: 6 }, (_, i) => burst.send(ines, [garage, raul][i % 2], 500)));
  const done = answers.filter(({ status }) => status === 201).length;
  assert.ok(done > 0 && done <= 4, `${done} transfers of 500 at the same time, with a limit of 2000`);
  assert.equal(await burst.balance(ines), ines.cents - done * 50_000);
});
test('who sends also gets a notice, with the amount and who received', async (t) => {
  const wallet = await openWallet(t);
  accepted(await wallet.send(ines, garage, 1250.5), 'a transfer');
  const told = await until(() => wallet.notices(ines), (list) => list.length > 0, NOTICE_MS);
  assert.ok(told.length > 0, 'a notice to who sent');
  assert.match(told[0], /R\$\s?1\.250,50/);
  assert.ok(told[0].includes(garage.name), told[0]);
});
