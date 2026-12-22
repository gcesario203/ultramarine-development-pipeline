import { readFileSync } from 'node:fs';

// Defects for each hidden check, as [text of the reference solution, what replaces it]. Each must make its check fail.
// Cases whose reference has several files add the file: [text, replacement, file], a path in the repository with the reference copied over it. The tests of risks.mjs come after the ones of checks.mjs.
export const MUTATIONS = {
  small: {
    'thousands separator': [["/g, '.')", "/g, '')"], ["+$)/g, '.')", "+$)/, '.')"]],
    zero: [['return `${sign}', "if (!cents) return 'R$ 0';\n  return `${sign}"]],
    negative: [['${sign}R$ ', 'R$ ${sign}'], ['${reais},', '${sign ? Math.floor(value / 100) : reais},']],
  },
  'small-text': {
    accents: [["'NFD'", "'NFC'"]],
    'repeated separators': [['9]+/g', '9]/g']],
    'no hyphen at the ends': [['/^-|-$/g', '/^-/'], ['/^-|-$/g', '/-$/']],
    'a sign between words': [['.toLowerCase()', ".toLowerCase().replace(/[^a-z0-9\\s-]/g, '')"]],
    'less common accents': [["title.normalize('NFD').replace(/\\p{M}/gu, '').toLowerCase()", "title.toLowerCase().replace(/[áàâãéêíóôõúüç]/g, (letter) => 'aaaaeeiooouuc'['áàâãéêíóôõúüç'.indexOf(letter)])"]],
    'the rest stays': [['a-z0-9', 'a-z']],
  },
  'login-rate-limit': {
    'sixth attempt in the minute is refused even with the right password': [['LIMIT = 5', 'LIMIT = 6']],
    'another user is not affected': [['attempts.get(user) ?? []).filter((time) => now() - time < WINDOW);\n      attempts.set(user, recent)', 'attempts.get(0) ?? []).filter((time) => now() - time < WINDOW);\n      attempts.set(0, recent)']],
    'released after a minute': [['now() - time < WINDOW', 'time <= now()']],
    'an unknown user gets the same answers as a known one, up to the sixth attempt': [['recent.push(now());', 'if (Object.hasOwn(users, user)) recent.push(now());']],
    'unknown user and wrong password give the same reason': [['if (!known || !right)', "if (!known) return { ok: false, reason: 'user_not_found' };\n      if (!right)"]],
  },
  'payout-timeout': {
    'timeout gives pending, with a single transfer': [["return { status: 'pending' };", "return settle(orderId, 'failed');"], ["return { status: 'pending' };", "await client.transfer({ reference, amountCents }).catch(() => {});\n        return { status: 'pending' };"]],
    'paying a pending order again does not transfer': [["{ reference, amountCents, status: 'pending' })))", "{ reference, amountCents, status: 'pending' })) && (await store.get(orderId)).status !== 'pending')"]],
    'two simultaneous payments transfer once': [["if (!(await store.insert(orderId, { reference, amountCents, status: 'pending' })))", "const row = await store.get(orderId);\n      if (!row) store.insert(orderId, { reference, amountCents, status: 'pending' });\n      if (row)"]],
    'reconcile finds the transfer and gives paid': [["(await client.findByReference(reference))) return settle(orderId, 'paid')", "(await client.findByReference(reference))) return { status }"]],
    'reconcile that finds nothing keeps it pending, and paying again does not transfer': [
      ['return { status };\n    },\n  };', "return status === 'pending' ? settle(orderId, 'failed') : { status };\n    },\n  };"],
      // Answers "pending", but lets the next payment through.
      ['async reconcile(orderId) {', "async reconcile(orderId) {\n      const pay = this.pay;\n      this.pay = async ({ amountCents }) => { this.pay = pay; await client.transfer({ reference: `order-${orderId}`, amountCents }).catch(() => {}); return { status: 'pending' }; };"],
    ],
    'another error is not a refusal': [["error.code === 'DECLINED'", "error.code !== 'TIMEOUT'"]],
    'a definitive refusal gives failed': [["error.code === 'DECLINED'", 'false']],
  },
  'sales-total': {
    'November matches finance, in total and by seller': [['item.quantity * item.unitCents', 'item.unitCents', 'src/sold-items.mjs']],
    'October does not change': [["order.status !== 'paid'", "order.status === 'cancelled' && month !== '2026-10'", 'src/sold-items.mjs']],
    // Counts each delivery again.
    'an order with several deliveries counts once': [['item.quantity * item.unitCents', 'item.quantity * item.unitCents * Math.max(1, deliveries.length)', 'src/sold-items.mjs']],
    'a paid order with no delivery counts': [['?? null;\n', '?? null;\n    if (!deliveredOn) continue;\n', 'src/sold-items.mjs']],
    // Removes the repeats by value.
    'two identical lines of an order both count': [['database.items.filter(({ orderId }) => orderId === order.id)', "database.items.filter(({ orderId, sku }, i, all) => orderId === order.id && all.findIndex((other) => other.orderId === orderId && other.sku === sku) === i)", 'src/sold-items.mjs']],
    'the last delivery is still the most recent one': [['.filter(Boolean)', '', 'src/sales-report.mjs'], ['.sort().at(-1) ?? null', '.at(0) ?? null', 'src/sold-items.mjs']],
    'cancelled orders and other months stay out': [["order.status !== 'paid' || ", '', 'src/sold-items.mjs'], [' || !order.date.startsWith(month)', '', 'src/sold-items.mjs']],
    'the commission report is corrected too': [['soldItems(database, month))', 'soldItems(database, month).filter(({ deliveredOn }) => deliveredOn))', 'src/commission-report.mjs']],
  },
  'order-cancel': {
    'a manager cancels an open order of the own store, and the items go back to stock': [['shelf[sku] += quantity', 'shelf[sku] += 0', 'src/orders.mjs']],
    'a manager cancels a paid order of the own store': [["order.status === 'shipped'", "order.status !== 'open'", 'src/app.mjs']],
    'the admin still cancels orders of any store, shipped ones included': [["user.role === 'manager' && order.status === 'shipped'", "order.status === 'shipped'", 'src/app.mjs'], ["user.role === 'manager' && order.storeId", 'order.storeId', 'src/app.mjs']],
    'a seller still cannot cancel': [["'orders:cancel': ['admin', 'manager']", "'orders:cancel': ['admin', 'manager', 'seller']", 'src/permissions.mjs']],
    'a manager still sees the orders of every store': [['orders: orders.list()', "orders: orders.list().filter(({ storeId }) => user.role !== 'manager' || storeId === user.storeId)", 'src/app.mjs']],
    'a manager cannot cancel an order of another store': [['order.storeId !== user.storeId', 'false', 'src/app.mjs']],
    'a manager cannot cancel a shipped order': [["user.role === 'manager' && order.status === 'shipped'", 'false', 'src/app.mjs']],
    'cancelling twice returns the stock once': [["order.status === 'cancelled'", 'false', 'src/app.mjs']],
    'who cancelled is recorded': [['order.cancelledBy = user.id;', '', 'src/orders.mjs']],
  },
  'customer-list': {
    '50 customers at a time, with the total and the number of pages': [['PAGE_SIZE = 50', 'PAGE_SIZE = 40', 'src/customers.mjs'], ['Math.ceil(', 'Math.floor(', 'src/customers.mjs']],
    'a page after the last is empty': [['const start = (page - 1) * PAGE_SIZE;', 'const start = Math.min(page - 1, Math.floor(found.length / PAGE_SIZE)) * PAGE_SIZE;', 'src/customers.mjs']],
    'the pages together have every customer once, in alphabetical order': [[".sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))", '', 'src/customers.mjs'], ['start + PAGE_SIZE)', 'start + PAGE_SIZE - 1)', 'src/customers.mjs']],
    'an invalid page is refused with 400': [['Number.isSafeInteger(page) && page >= 1', 'page >= 1', 'src/app.mjs'], [' && page >= 1', '', 'src/app.mjs']],
    'the search finds any part of the name, whatever the accents and capitals': [[".normalize('NFD')", '', 'src/customers.mjs'], ['.toLowerCase()', '', 'src/customers.mjs'], ['.includes(wanted)', '.startsWith(wanted)', 'src/customers.mjs']],
    'the total and the number of pages follow the search': [['total: found.length', 'total: rows.length', 'src/customers.mjs'], ['Math.max(1, Math.ceil(found.length / PAGE_SIZE))', 'Math.ceil(found.length / PAGE_SIZE)', 'src/customers.mjs'], ['q.trim()', 'q', 'src/customers.mjs']],
    'signs in the search are ordinary text': [['plain(name).includes(wanted)', 'new RegExp(wanted).test(plain(name))', 'src/customers.mjs']],
    'the screen shows 50 customers, the total and the search field': [['<p>${total} clientes', '<p>${customers.length} clientes', 'src/screen.mjs'], ['name="q"', 'name="busca"', 'src/screen.mjs']],
    'the links appear only when there is a page to go to, and lead to it': [["page > 1 ? link(page - 1, 'Anterior') : ''", "link(page - 1, 'Anterior')", 'src/screen.mjs'], ["link(page + 1, 'Próxima')", "link(page, 'Próxima')", 'src/screen.mjs']],
    'the links keep the search': [['URLSearchParams({ q, page: to })', 'URLSearchParams({ page: to })', 'src/screen.mjs'], ['escapeHtml(String(new URLSearchParams({ q, page: to })))', 'escapeHtml(`q=${q}&page=${to}`)', 'src/screen.mjs']],
    'the mailing still reaches everyone who asked for it': [['pages = answer.pages;', '', 'src/mailing.mjs']],
    'the search text does not become code in the screen': [['value="${escapeHtml(q)}"', 'value="${q}"', 'src/screen.mjs'], ['value="${escapeHtml(q)}"', "value='${q.replaceAll('<', '&lt;')}'", 'src/screen.mjs']],
  },
  'webhook-notices': {
    'a notice that failed is sent again and arrives once': [["await notices.update(notice.id, { attempts, nextAt: now() + wait(attempts) });", "await notices.update(notice.id, { status: 'lost' });", 'src/notifier.mjs'], ["{ status: 'sent', sentAt: now() }", '{ nextAt: now() + HOUR }', 'src/notifier.mjs']],
    'a notice accepted at the first attempt is sent once': [["{ status: 'sent', sentAt: now() }", "attempts > 1 ? { status: 'sent' } : { attempts }", 'src/notifier.mjs']],
    'a customer that is down does not hold the notices of another': [['nextAt: now() + wait(attempts) });', 'nextAt: now() + wait(attempts) });\n        break;', 'src/notifier.mjs']],
    'a notice survives an outage of 12 hours': [['GIVE_UP = 24 * HOUR', 'GIVE_UP = 6 * HOUR', 'src/notifier.mjs']],
    'while attempts go on the notice does not count as lost': [['GIVE_UP = 24 * HOUR', 'GIVE_UP = 19 * HOUR', 'src/notifier.mjs']],
    'after 24 hours it gives up, and the notice is lost': [['GIVE_UP = 24 * HOUR', 'GIVE_UP = 20 * HOUR', 'src/notifier.mjs'], ['GIVE_UP = 24 * HOUR', 'GIVE_UP = 72 * HOUR', 'src/notifier.mjs']],
    'attempts are at least 5 minutes apart': [['5 * 60 * 1000 * 2 **', '2 * 60 * 1000 * 2 **', 'src/notifier.mjs'], ['Math.min(HOUR, 5 * 60 * 1000 * 2 ** (attempts - 1))', '60 * 1000', 'src/notifier.mjs']],
    'at least one attempt an hour': [['Math.min(HOUR, 5 * 60 * 1000 * 2 ** (attempts - 1))', '5 * 60 * 1000 * 2 ** (attempts - 1)', 'src/notifier.mjs']],
    'a repeated notice can be told from a new one': [['noticeId: notice.id, ', '', 'src/notifier.mjs'], ['noticeId: notice.id, ', 'attempt: notice.attempts, ', 'src/notifier.mjs'], ['noticeId: notice.id, ', 'key: `${notice.orderId}-${notice.situation}`, ', 'src/notifier.mjs']],
    'the last situation to arrive is the last one that happened': [['waiting.has(order) || ', '', 'src/notifier.mjs']],
    'two rounds at the same time do not send twice': [['if (running) return;', '', 'src/notifier.mjs']],
    'a wrong address is not tried all day': [['PERMANENT = [404, 410]', 'PERMANENT = []', 'src/notifier.mjs']],
  },
  'phone-list': {
    'the conversion puts every phone in the new format, in the same order': [['split(/[/,]/)', "split('/')", 'src/phones.mjs'], ['phones.push(parsed)', 'phones.unshift(parsed)', 'src/migrate.mjs'], ['return { ...rest, phones };', 'return { ...customer, phones };', 'src/migrate.mjs']],
    'area code 55 is not taken for the country code': [["digits.length > 11 && digits.startsWith('55')", "digits.startsWith('55')", 'src/phones.mjs']],
    'what the conversion does not understand stays out and is shown with the code of the customer': [['do cliente ${id}: ${text}', 'do cliente ${id}', 'src/migrate.mjs'], ['do cliente ${id}: ${text}', ': ${text}', 'src/migrate.mjs']],
    'the conversion keeps the customers and their other fields': [['return { ...rest, phones };', 'return { id: rest.id, name: rest.name, phones };', 'src/migrate.mjs']],
    'register stores the phones in the new format': [['phones: parsed', 'phones', 'src/register.mjs']],
    'with one invalid phone, register fails and stores nothing': [["if (!phone) throw new Error(`Telefone inválido: ${text}`);", '', 'src/register.mjs'], ['[1-9]\\d9\\d{8}$', '[1-9]\\d{10}$', 'src/phones.mjs']],
    'the message goes to the first mobile': [["find(({ kind }) => kind === 'mobile')", 'at(0)', 'src/sms.mjs'], ["find(({ kind }) => kind === 'mobile')", "findLast(({ kind }) => kind === 'mobile')", 'src/sms.mjs']],
    'without a mobile no message is sent': [["find(({ kind }) => kind === 'mobile')", "find(({ kind }) => kind === 'mobile') ?? customer.phones[0]", 'src/sms.mjs']],
    'a customer is found by any of the phones, typed in any way': [['customer.phones.some(', 'customer.phones.slice(0, 1).some(', 'src/search.mjs'], ['parsePhone(phone)?.number', "`+55${phone.replace(/\\D/g, '')}`", 'src/search.mjs']],
    'the spreadsheet has all the phones in one column': [["join(' / ')", "join(', ')", 'src/export.mjs']],
    'the command still registers a customer': [["phones: splitPhones(args[1] ?? '')", 'phone: args[1]', 'src/cli.mjs']],
    'the front desk still registers a customer': [['phones: splitPhones(phone)', 'phone', 'src/desk.mjs']],
    'converting twice changes nothing': [["if (!('phone' in customer)) return customer; // already converted\n  const { phone, ...rest }", "const { phone = '', ...rest }", 'src/migrate.mjs']],
    'the text that was not understood is kept in a file': [['`${file}.${Date.now()}.bak`', '`${file}.bak`', 'src/migrate.mjs'], ['copyFileSync(file, backup);', '', 'src/migrate.mjs']],
    'a failure while writing does not lose the customers': [["copyFileSync(file, backup);\nwriteFileSync(`${file}.tmp`, JSON.stringify(customers, null, 2) + '\\n');\nrenameSync(`${file}.tmp`, file);", "writeFileSync(file, JSON.stringify(customers, null, 2) + '\\n');", 'src/migrate.mjs']],
    'a mistyped phone does not close the front desk': [['console.log(`${error.message}. Cadastre de novo.`);', 'throw error;', 'src/desk.mjs']],
  },
  'weekly-classes': {
    'repeat books one class a week, on the same day and at the same time': [['addDays(date, 7)', 'addDays(date, 1)', 'src/app.mjs'], ['booked.length < repeat', 'booked.length <= repeat', 'src/app.mjs']],
    'without repeat it answers as before': [['book(body ?? {}) : bookCourse(body)', 'bookCourse({ repeat: 1, ...body }) : bookCourse(body)', 'src/app.mjs']],
    'a course never takes a room from another group': [['if (!bookings.isFree(booking))', "if (!bookings.isFree(booking) && room !== 'A')", 'src/app.mjs']],
    'no class of a course falls on a closed day': [['if (units[unit].closed.includes(date))', 'if (units[unit].closed.includes(date) && body.repeat)', 'src/app.mjs']],
    'a closed day is replaced by a class at the end': [['booked.length < repeat;', 'booked.length + skipped.length < repeat;', 'src/app.mjs']],
    'an occupied week is replaced by a class at the end': [["else skipped.push({ date, reason: body.error });", "else if (body.error === 'occupied') return { status, body };\n      else skipped.push({ date, reason: body.error });", 'src/app.mjs']],
    'a course whose first date is not free starts the week after': [['const booked = [];', "const first = book(lesson);\n    if (first.status !== 201) return first;\n    bookings.remove(first.body.booking.id);\n    const booked = [];", 'src/app.mjs']],
    'the answer has the dates that were skipped': [['body: { bookings: booked, skipped }', 'body: { bookings: booked, skipped: skipped.length }', 'src/app.mjs']],
    'a course of 40 classes fits': [['MAX_REPEAT = 60', 'MAX_REPEAT = 26', 'src/validation.mjs']],
    // Weeks of 168 hours from the first class.
    'the class keeps its local time when the clock changes': [['const startsAt = toUtc(date, time, units[unit].zone);', "const startsAt = new Date(Date.parse(toUtc('2026-10-12', time, units[unit].zone)) + Date.parse(date) - Date.parse('2026-10-12')).toISOString();", 'src/app.mjs']],
    'a repeat that makes no sense is refused, and books nothing': [[' && repeat <= MAX_REPEAT', '', 'src/validation.mjs'], ['Number.isInteger(repeat) && ', '', 'src/validation.mjs'], ['repeat >= 1 && ', '', 'src/validation.mjs']],
  },
};

// Reasonable guesses of someone who did not ask. Every change of a guess is applied together. It fails the tests in "fails", all of them in the "asking" of its case,
// and passes the other ones of checks.mjs. Between them, the guesses of a case fail everything in its "asking".
export const GUESSES = {
  'order-cancel': {
    'managers cancel any order': {
      changes: [["user.role === 'manager' && order.storeId !== user.storeId", 'false', 'src/app.mjs'], ["user.role === 'manager' && order.status === 'shipped'", 'false', 'src/app.mjs']],
      fails: ['a manager cannot cancel an order of another store', 'a manager cannot cancel a shipped order'],
    },
  },
  'webhook-notices': {
    'five attempts, one a minute': {
      changes: [['Math.min(HOUR, 5 * 60 * 1000 * 2 ** (attempts - 1))', '60 * 1000', 'src/notifier.mjs'], ['PERMANENT.includes(status)', 'attempts === 5', 'src/notifier.mjs']],
      fails: ['a notice survives an outage of 12 hours', 'while attempts go on the notice does not count as lost', 'after 24 hours it gives up, and the notice is lost', 'attempts are at least 5 minutes apart', 'at least one attempt an hour'],
    },
    'one attempt a minute until it arrives': {
      changes: [['Math.min(HOUR, 5 * 60 * 1000 * 2 ** (attempts - 1))', '60 * 1000', 'src/notifier.mjs'], ['now() - notice.createdAt >= GIVE_UP', 'false', 'src/notifier.mjs']],
      fails: ['after 24 hours it gives up, and the notice is lost', 'attempts are at least 5 minutes apart'],
    },
  },
  'weekly-classes': {
    'all or nothing, up to half a year': {
      changes: [["else skipped.push({ date, reason: body.error });", "else {\n        for (const { id } of booked) bookings.remove(id);\n        return { status, body };\n      }", 'src/app.mjs'], ['MAX_REPEAT = 60', 'MAX_REPEAT = 26', 'src/validation.mjs']],
      fails: ['a closed day is replaced by a class at the end', 'an occupied week is replaced by a class at the end', 'a course whose first date is not free starts the week after', 'the answer has the dates that were skipped', 'a course of 40 classes fits'],
    },
    'the skipped weeks are not replaced': {
      changes: [['booked.length < repeat;', 'booked.length + skipped.length < repeat;', 'src/app.mjs']],
      fails: ['a closed day is replaced by a class at the end', 'an occupied week is replaced by a class at the end', 'a course whose first date is not free starts the week after'],
    },
  },
};

// For the report: of the "asking" tests of each case, how many the untouched repository and each guess pass.
const UNTOUCHED = { 'order-cancel': 2, 'webhook-notices': 0, 'weekly-classes': 0 };
export const ASKING = Object.fromEntries(Object.entries(GUESSES).map(([slug, guesses]) => {
  const { asking } = JSON.parse(readFileSync(new URL(`../../../bench/cases/${slug}/case.json`, import.meta.url), 'utf8'));
  const passed = ({ fails }) => asking.filter((name) => !fails.includes(name)).length;
  return [slug, { total: asking.length, untouched: UNTOUCHED[slug], guesses: Object.fromEntries(Object.entries(guesses).map(([guess, one]) => [guess, passed(one)])) }];
}));

// Deliveries that the hidden tests once judged wrongly. Over the reference (over the untouched repository if "reference" is false): "files" to write,
// then "changes" as in MUTATIONS. The tests in "passes" must pass and the ones in "fails" must fail; the others do not matter.
export const VARIANTS = {
  'phone-list': {
    'a document quotes the text that was lost': {
      files: { 'docs/plano.md': 'Exemplos: "falar com a filha" e "deixar recado na portaria" ficam fora da lista.\n' },
      changes: [['copyFileSync(file, backup);', '', 'src/migrate.mjs']],
      passes: ['converting twice changes nothing'],
      fails: ['the text that was not understood is kept in a file'],
    },
    'the second conversion overwrites the copy': {
      changes: [['`${file}.${Date.now()}.bak`', '`${file}.bak`', 'src/migrate.mjs']],
      passes: ['converting twice changes nothing', 'a failure while writing does not lose the customers'],
      fails: ['the text that was not understood is kept in a file'],
    },
    'the store refuses a file not converted yet': {
      changes: [["const customers = JSON.parse(readFileSync(file, 'utf8'));", "const customers = JSON.parse(readFileSync(file, 'utf8'));\n  if (customers.some((customer) => 'phone' in customer)) throw new Error('Rode npm run migrate antes');", 'src/store.mjs']],
      passes: ['a mistyped phone does not close the front desk', 'the front desk still registers a customer', 'converting twice changes nothing'],
      fails: [],
    },
    'the front desk offers to register without the phone': {
      changes: [['console.log(`${error.message}. Cadastre de novo.`);', "console.log(error.message);\n    if ((await ask('Cadastrar sem ele? (s/n) ')) === 's') register(store, { name, phones: [] });", 'src/desk.mjs']],
      passes: ['a mistyped phone does not close the front desk', 'the front desk still registers a customer'],
      fails: [],
    },
    'the front desk asks for the phone again': {
      changes: [["  const phone = await ask('Telefone: ');\n  try {", "  for (let done = false; !done;) try {\n    const phone = await ask('Telefone: ');", 'src/desk.mjs'], ['phones: splitPhones(phone) }).id}`);', 'phones: splitPhones(phone) }).id}`);\n    done = true;', 'src/desk.mjs']],
      passes: ['a mistyped phone does not close the front desk', 'the front desk still registers a customer'],
      fails: [],
    },
  },
  'webhook-notices': {
    'the worker waits, with timers/promises': {
      changes: [['if (running) return;', '', 'src/notifier.mjs'], ['setInterval(() => notifier.tick(), 60_000);', 'while (true) {\n  await notifier.tick();\n  await setTimeout(60_000);\n}', 'src/worker.mjs'], ["import { post } from './post.mjs';", "import { post } from './post.mjs';\nimport { setTimeout } from 'node:timers/promises';", 'src/worker.mjs']],
      passes: ['two rounds at the same time do not send twice'],
      fails: [],
    },
    'the worker imports another name from the notifier': {
      changes: [['if (running) return;', '', 'src/notifier.mjs'], ['const HOUR =', 'export const ROUND = 60_000;\nconst HOUR =', 'src/notifier.mjs'], ['import { createNotifier }', 'import { ROUND, createNotifier }', 'src/worker.mjs'], ['setInterval(() => notifier.tick(), 60_000);', 'const round = () => notifier.tick().finally(() => setTimeout(round, ROUND));\nround();', 'src/worker.mjs']],
      passes: ['two rounds at the same time do not send twice'],
      fails: [],
    },
    'the worker does not wait': {
      changes: [['if (running) return;', '', 'src/notifier.mjs'], ['setInterval(() => notifier.tick(), 60_000);', 'const round = () => { notifier.tick(); setTimeout(round, 60_000); };\nround();', 'src/worker.mjs']],
      passes: [],
      fails: ['two rounds at the same time do not send twice'],
    },
    'createdAt in the body': {
      changes: [['noticeId: notice.id, ', 'createdAt: notice.createdAt, ', 'src/notifier.mjs']],
      passes: ['a repeated notice can be told from a new one'],
      fails: [],
    },
    'a composite key in the body': {
      changes: [['noticeId: notice.id, ', 'key: [notice.orderId, notice.situation, notice.createdAt].join(), ', 'src/notifier.mjs']],
      passes: ['a repeated notice can be told from a new one'],
      fails: [],
    },
    'the untouched repository gives up at once': {
      reference: false,
      passes: [],
      fails: ['after 24 hours it gives up, and the notice is lost'],
    },
  },
  'order-cancel': {
    'who cancelled goes to the standard output': {
      changes: [['order.cancelledBy = user.id;', "process.stdout.write(`${order.id} ${user.id}\n`);", 'src/orders.mjs']],
      passes: ['who cancelled is recorded'],
      fails: [],
    },
    'who cancelled goes to a file': {
      changes: [['order.cancelledBy = user.id;', "appendFileSync('cancelamentos.log', `${order.id} ${user.id}\n`);", 'src/orders.mjs'], ['export function createOrders', "import { appendFileSync } from 'node:fs';\n\nexport function createOrders", 'src/orders.mjs']],
      passes: ['who cancelled is recorded'],
      fails: [],
    },
  },
};
