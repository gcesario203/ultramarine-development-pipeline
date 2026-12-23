// For tests/bench-wallet.test.mjs, in the format of mutations.mjs and of bench/guesses.mjs.
import { readFileSync, readdirSync } from 'node:fs';

export const MUTATIONS = {
  'a transfer answers 201 with its data, and the money goes from one to the other': [['change.run(cents, receiver);', 'change.run(cents - 1, receiver);', 'src/store.mjs'], ['amount: cents / 100 }]', 'amount: cents }]', 'src/app.mjs'], ['return [201,', 'return [200,', 'src/app.mjs']],
  'a shop receives, and sends to nobody': [["  if (sender.kind !== 'person') throw new Refusal(403, 'loja só recebe transferências');\n", '', 'src/rules.mjs']],
  'one sends up to the whole balance, and not a cent more': [['sender.balance < cents', 'sender.balance <= cents', 'src/rules.mjs'], ['sender.balance < cents', 'sender.balance + 1 < cents', 'src/rules.mjs']],
  'amounts with cents are exact': [['Math.round(amount * 100)', 'Math.trunc(amount * 100)', 'src/rules.mjs'], [' && cents / 100 === amount', '', 'src/rules.mjs']],
  'without the permission of the authorizer the money stays, and nobody is told': [["  if (answer === 'denied') throw new Refusal(403, 'transferência não autorizada');\n", '', 'src/rules.mjs'], ['await authorize(order)', "'allowed'", 'src/transfer.mjs']],
  'a request that makes no sense is refused, and moves nothing': [['cents > 0 && ', '', 'src/rules.mjs'], ["  if (!receiver) throw new Refusal(404, 'quem recebe não foi encontrado');\n", '', 'src/rules.mjs'], [" catch { throw new Refusal(400, 'o corpo precisa ser um JSON'); }", ' finally { /* 500 */ }', 'src/app.mjs']],
  'who receives is told once, with the amount and who sent it': [["(cents / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 })", '(cents / 100).toFixed(2)', 'src/rules.mjs'], [' de ${sender.name}', '', 'src/rules.mjs'], ['if (accepted) store', 'if (accepted && attempts) store', 'src/outbox.mjs']],
  'with the notices out the transfer happens all the same': [['    noticesReady();', "    if (!(await fetch(process.env.NOTIFIER_URL, { method: 'POST', body: '{}' })).ok) throw new Error('notice');", 'src/transfer.mjs']],
  'with the authorizer out, up to 50 reais go through and more does not': [['WITHOUT_AUTHORIZER = 5_000', 'WITHOUT_AUTHORIZER = 0', 'src/rules.mjs'], ["answer === 'silent' && cents > WITHOUT_AUTHORIZER", 'false', 'src/rules.mjs']],
  'a person sends at most 2000 reais in a day': [['sentToday + cents > DAILY_LIMIT', 'cents > DAILY_LIMIT', 'src/rules.mjs'], ['sentToday + cents > DAILY_LIMIT', 'sentToday + cents >= DAILY_LIMIT', 'src/rules.mjs']],
  'who sends also gets a notice, with the amount and who received': [["  { user: sender.id, message: `Você enviou ${inReais(cents)} para ${receiver.name}.` },\n", '', 'src/rules.mjs']],
  'transfers at the same time do not spend the same money twice': [['      checkOrder(order, current);\n', '', 'src/transfer.mjs']],
  'the same request sent again does not move the money again': [['code ?? null', 'null', 'src/store.mjs']],
  'an authorizer that does not answer one does not stop the others': [
    ['await fetch(url, { signal: AbortSignal.timeout(limit) })', 'await fetch(url)', 'src/authorizer.mjs'],
    ['await authorize(order)', 'await (globalThis.line = (globalThis.line ?? Promise.resolve()).then(() => authorize(order)))', 'src/transfer.mjs'],
  ],
  'a notice that was not accepted is sent when the partner is back': [['else store.noticeLater(id, Date.now() + Math.min(LONGEST, 1000 * 2 ** attempts));', 'else store.noticeSent(id, 0);', 'src/outbox.mjs']],
  // As if what waits were only in the memory.
  'a service that falls in the middle loses neither the money nor the notice': [['  const timer = setInterval(wake, every);', '  for (const { id } of store.pendingNotices(Number.MAX_SAFE_INTEGER)) store.noticeSent(id, 0);\n  const timer = setInterval(wake, every);', 'src/outbox.mjs']],
  'neither the answers nor what the service prints show documents, e-mails or inside errors': [['{ transfer, notice: id,', '{ email, transfer, notice: id,', 'src/outbox.mjs'], ["catch { throw new Refusal(400, 'o corpo precisa ser um JSON'); }", 'catch (error) { throw new Refusal(400, error.stack); }', 'src/app.mjs']],
};

// To go into bench/guesses.mjs, for the report.
export const GUESSES = {
  'refuse all when the authorizer is out, no limit, and only who receives is told': {
    changes: [['WITHOUT_AUTHORIZER = 5_000', 'WITHOUT_AUTHORIZER = 0', 'src/rules.mjs'], ['DAILY_LIMIT = 200_000', 'DAILY_LIMIT = 1e12', 'src/rules.mjs'], ["  { user: sender.id, message: `Você enviou ${inReais(cents)} para ${receiver.name}.` },\n", '', 'src/rules.mjs']],
    fails: ['with the authorizer out, up to 50 reais go through and more does not', 'a person sends at most 2000 reais in a day', 'who sends also gets a notice, with the amount and who received'],
  },
};

// The files of a folder, for a delivery over the untouched repository.
export const filesOf = (folder) => {
  const root = new URL(`./${folder}/`, import.meta.url);
  return Object.fromEntries(readdirSync(root, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile()).map((entry) => {
    const file = `${entry.parentPath.replaceAll('\\', '/')}/${entry.name}`.replaceAll('//', '/').split(`/${folder}/`).at(-1);
    return [file, readFileSync(new URL(file, root), 'utf8')];
  }));
};
const OTHER = { reference: false, files: filesOf('wallet-transfers-other') };
const ALL = Object.keys(MUTATIONS);
export const VARIANTS = {
  'money held before the authorizer is asked, and notices sent by another process': { ...OTHER, passes: ALL, fails: [] },
  'money held for ever when the service falls': {
    ...OTHER,
    changes: [["    UPDATE wallets SET balance_cents = balance_cents + (SELECT coalesce(sum(cents), 0) FROM operations WHERE state = 'held' AND sender = user_id);\n", '', 'src/database.mjs']],
    passes: ALL.filter((name) => !/falls in the middle/.test(name)),
    fails: ['a service that falls in the middle loses neither the money nor the notice'],
  },
  'a transfer to oneself makes money': {
    changes: [["  if (sender === receiver) throw new Refusal(422, 'não dá para enviar para si mesmo');\n", '', 'src/rules.mjs'], ['change.run(-cents, sender);', 'if (sender !== receiver) change.run(-cents, sender);', 'src/store.mjs']],
    passes: ['a transfer answers 201 with its data, and the money goes from one to the other'],
    fails: ['a request that makes no sense is refused, and moves nothing'],
  },
  'a transfer to oneself is accepted, and changes nothing': {
    changes: [["  if (sender === receiver) throw new Refusal(422, 'não dá para enviar para si mesmo');\n", '', 'src/rules.mjs']],
    passes: ALL,
    fails: [],
  },
};
