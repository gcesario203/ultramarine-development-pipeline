// Defects for each hidden check, as [text of the reference solution, what replaces it]. Each must make its check fail.
// Cases whose reference has several files add the file: [text, replacement, file], a path in the repository with the reference copied over it. The tests of risks.mjs come after the ones of checks.mjs.
import { readFileSync, readdirSync } from 'node:fs';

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
  'due-date': {
    'the 31st becomes the last day of a month with 30 days': [['Math.min(day, lastDay)', '(month + count) % 12 === 2 ? Math.min(day, lastDay) : day', 'src/due-date.mjs']],
    'at the end of January the due date is the last day of February': [['Math.min(day, lastDay)', 'Math.min(day, 30)', 'src/due-date.mjs']],
    'in a leap year February goes up to the 29th': [['const lastDay = new Date(Date.UTC(year, month + count, 0)).getUTCDate();', 'const lastDay = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][(month - 1 + count) % 12];', 'src/due-date.mjs']],
    'a day that the next month has stays the same, also into the next year': [['Math.min(day, lastDay)', 'day > 28 ? lastDay : day', 'src/due-date.mjs'], ['Date.UTC(year, month - 1 + count, Math.min', 'Date.UTC(year, (month - 1 + count) % 12, Math.min', 'src/due-date.mjs']],
    'the result does not depend on the time zone of the machine': [['new Date(Date.UTC(year, month - 1 + count, Math.min(day, lastDay)))', 'new Date(year, month - 1 + count, Math.min(day, lastDay))', 'src/due-date.mjs']],
    'renewing still counts the month and keeps the rest': [['    ...subscription,\n', '    id: subscription.id,\n    startDate: subscription.startDate,\n', 'src/renew.mjs'], ['    paidMonths,\n', '', 'src/renew.mjs']],
    'after a shorter month the due date goes back to the day of the enrolment': [['addMonths(subscription.startDate, paidMonths + 1)', 'addMonths(subscription.dueDate, 1)', 'src/renew.mjs'], ['addMonths(subscription.startDate, paidMonths + 1)', "addMonths(subscription.startDate.slice(0, 8) + '31', paidMonths + 1)", 'src/renew.mjs']],
    // The day of the enrolment in the saved month, which skips January.
    'a due date that had already moved goes back to its day': [['addMonths(subscription.startDate, paidMonths + 1)', 'addMonths(subscription.dueDate.slice(0, 8) + subscription.startDate.slice(8), 1)', 'src/renew.mjs']],
  },
  'support-queue': {
    'a ticket that is urgent in every way passes an older one': [['byDeadline(a, b) || byArrival(a, b)', 'byArrival(a, b)', 'src/queue.mjs']],
    'closed tickets stay out and all the others stay in': [["ticket.status !== 'closed'", "ticket.status === 'open'", 'src/queue.mjs'], ["ticket.status !== 'closed'", 'true', 'src/queue.mjs'], ["ticket.status !== 'closed'", "ticket.status !== 'closed' && ticket.dueAt", 'src/queue.mjs']],
    'the list received does not change': [["return tickets\n    .filter((ticket) => ticket.status !== 'closed')\n    .sort(", 'return tickets.sort(', 'src/queue.mjs']],
    'the screen follows the queue': [["    .join('\\n');", "    .reverse()\n    .join('\\n');", 'src/screen.mjs']],
    'the closest deadline comes first, whatever the priority': [['byDeadline(a, b) ||', "(b.priority === 'high') - (a.priority === 'high') || byDeadline(a, b) ||", 'src/queue.mjs']],
    'a premium customer does not pass a closer deadline': [['byDeadline(a, b) ||', "(b.plan === 'premium') - (a.plan === 'premium') || byDeadline(a, b) ||", 'src/queue.mjs']],
    'overdue tickets come first, the most overdue at the top': [['date ? Date.parse(date) : Infinity', 'date && Date.parse(date) > Date.now() ? Date.parse(date) : Infinity', 'src/queue.mjs']],
    'tickets without a deadline come last, in order of arrival': [['date ? Date.parse(date) : Infinity', 'Number(new Date(date))', 'src/queue.mjs'], ['time(a.dueAt) === time(b.dueAt) ? 0 : time(a.dueAt) - time(b.dueAt)', 'a.dueAt === b.dueAt ? b.id - a.id : time(a.dueAt) - time(b.dueAt)', 'src/queue.mjs']],
    'with the same deadline, the one that arrived first': [[' || byArrival(a, b)', '', 'src/queue.mjs'], ['|| byArrival(a, b)', "|| (b.priority === 'high') - (a.priority === 'high') || byArrival(a, b)", 'src/queue.mjs']],
    'deadlines written with different time zones are compared by the real time': [['time(a.dueAt) - time(b.dueAt))', "(a.dueAt ?? '9').localeCompare(b.dueAt ?? '9'))", 'src/queue.mjs']],
  },
  'product-import': {
    'the good rows enter, and imported counts them': [['imported += 1;', 'imported = line;', 'src/import-products.mjs']],
    'each refused row has its line and field, in the order of the file': [['line: index + 1', 'line: index', 'src/csv.mjs'], ['rejected.push({ line, field })', 'rejected.unshift({ line, field })', 'src/import-products.mjs']],
    'blank lines are ignored, and count in the number of the line': [[".map((content, index) => ({ line: index + 1, content }))\n    .filter(({ content }) => content.trim() !== '')", ".filter((content) => content.trim() !== '')\n    .map((content, index) => ({ line: index + 1, content }))", 'src/csv.mjs'], ["    .filter(({ content }) => content.trim() !== '')\n", '', 'src/csv.mjs']],
    'a row with several problems shows the first column': [['Object.keys(VALID).find(', 'Object.keys(VALID).findLast(', 'src/import-products.mjs']],
    'prices with and without the thousands separator are accepted': [['(\\d+|\\d{1,3}(\\.\\d{3})+)', '\\d{1,3}(\\.\\d{3})*', 'src/import-products.mjs'], ["Number(text.replace(/[.,]/g, ''))", "Math.floor(Number(text.replaceAll('.', '').replace(',', '.')) * 100)", 'src/import-products.mjs']],
    // The conversion of the repository, which takes 12.50 for 1250.
    'any other price is refused': [["PRICE.test(text) ? Number(text.replace(/[.,]/g, '')) : null", "text ? Math.round(Number(text.replaceAll('.', '').replace(',', '.')) * 100) : null", 'src/import-products.mjs'], ['priceCents(text) > 0', 'priceCents(text) !== null', 'src/import-products.mjs']],
    'stock is a whole number from zero': [['/^\\d+$/.test(text)', "text !== '' && Number(text) >= 0", 'src/import-products.mjs'], ['/^\\d+$/.test(text)', 'Number(text) > 0', 'src/import-products.mjs']],
    'an existing product is updated only by a good row': [['      rejected.push({ line, field });', "      rejected.push({ line, field });\n      if (field === 'estoque') catalog.upsert({ sku: row.sku, name: row.nome });", 'src/import-products.mjs']],
    'the command saves the good rows and shows the count and what was refused': [['Linha ${line}: ', '', 'src/cli.mjs'], ['saveCatalog(catalogFile, catalog);', 'if (!rejected.length) saveCatalog(catalogFile, catalog);', 'src/cli.mjs']],
    'refused rows do not make the command end with an error': [['for (const sku of repeated)', 'if (rejected.length) process.exitCode = 1;\nfor (const sku of repeated)', 'src/cli.mjs']],
    'when a SKU is repeated the last row stays': [['if (seen.has(row.sku)) repeated.add(row.sku);', 'if (seen.has(row.sku)) {\n      repeated.add(row.sku);\n      continue;\n    }', 'src/import-products.mjs']],
    'accents of a file saved by Excel are not broken in silence': [["'utf-8', { fatal: true }", "'utf-8'", 'src/cli.mjs'], ["new TextDecoder('utf-8', { fatal: true }).decode(bytes)", "new TextDecoder('windows-1252').decode(bytes)", 'src/cli.mjs']],
    'a name with quotes is not stored with the marks of the file': [["quoted.replaceAll('\"\"', '\"')", '`"${quoted}"`', 'src/csv.mjs']],
    'a repeated SKU is pointed out': [['if (seen.has(row.sku)) repeated.add(row.sku);', '', 'src/import-products.mjs']],
  },
  'delivery-date': {
    'the site shows the same dates as before': [['saturday: false', 'saturday: true', 'src/site/checkout.mjs'], ['from14: true', 'from14: false', 'src/site/checkout.mjs']],
    'the counter shows the same dates as before': [['saturday: true', 'saturday: false', 'src/counter/receipt.mjs']],
    'the e-mail shows the same dates as before': [['from14: false', 'from14: true', 'src/email/confirmation.mjs']],
    'the file has the holidays of today, as a list of dates': [['  "2026-12-25"\n', '  "2026-12-25",\n  "2027-01-01"\n', 'data/holidays.json']],
    'a holiday added to the file moves the three dates': [['!holidays.includes(', "!holidays.filter((day) => day !== '2026-11-17').includes(", 'src/delivery-date.mjs']],
    'the file is the only list of holidays': [["'utf8'));\n", "'utf8')).concat('2026-11-20');\n", 'src/delivery-date.mjs']],
    'a date written wrongly in the file is not ignored in silence': [['if (!valid) throw', 'if (false) throw', 'src/delivery-date.mjs']],
  },
  'promotions-page': {
    'all the promotions appear, from the lowest position to the highest': [['a.position - b.position', 'String(a.position).localeCompare(String(b.position))', 'src/page.mjs'], ['.toSorted((a, b) => a.position - b.position)', '', 'src/page.mjs']],
    'the view of new subscribers has only their promotions, in the same order': [['has: ({ newSubscribersOnly }) => newSubscribersOnly', 'has: () => true', 'src/page.mjs'], ['a.position - b.position', "(view.key === 'todas' ? a.position - b.position : 0)", 'src/page.mjs']],
    'one can go from a view to the other and back': [['VIEWS.map((one)', "VIEWS.filter((one) => view.key !== 'todas' || one === view).map((one)", 'src/page.mjs']],
    'each promotion shows its description, its image and its two buttons': [['<p>${escape(description)}</p>\n', '', 'src/page.mjs'], ['src="${escape(image)}"', 'src="${escape(image)}.png"', 'src/page.mjs'], ['${escape(joinLabel)}', 'Participar', 'src/page.mjs'], ['${escape(termsLabel)}', 'Regulamento', 'src/page.mjs']],
    'on a phone of 320 or 360 px nothing goes beyond the side of the screen': [['<meta name="viewport" content="width=device-width, initial-scale=1">\n', '', 'src/page.mjs'], ['minmax(min(100%, 280px), 1fr)', 'minmax(320px, 1fr)', 'public/style.css']],
    'on a computer the promotions use the width of the screen': [['max-width: 1200px', 'max-width: 480px', 'public/style.css']],
    'the two views leave no error in the console': [['</main>\n', '</main>\n<script>none();</script>\n', 'src/page.mjs'], ['</main>\n', '</main>\n<script src="/none.js"></script>\n', 'src/page.mjs']],
    'the page opens on the promotions of new subscribers': [['?? VIEWS[0]', '?? VIEWS[1]', 'src/page.mjs']],
    'the addresses already sent open each one its view': [["key: 'todas'", "key: 'all'", 'src/page.mjs']],
    'the button to take part leads to the subscription with that promotion': [['/entrar?origem=${encodeURIComponent(id)}', '/entrar', 'src/page.mjs']],
    'the button of the terms leads to the terms of that promotion': [['/documentos/${encodeURIComponent(id)}', '/documentos', 'src/page.mjs']],
    'the texts of a promotion do not become code in the page': [['${escape(title)}', '${title}', 'src/page.mjs'], ['/[&<>"\']/g', '/[&<>]/g', 'src/page.mjs']],
    'when the promotions do not load the page says so': [['.catch(() => undefined)', '', 'src/app.mjs'], ['Não conseguimos mostrar as promoções agora. Tente de novo daqui a pouco.', '', 'src/page.mjs'], ['Não conseguimos mostrar as promoções agora. Tente de novo daqui a pouco.', 'Nenhuma promoção por aqui nesta semana.', 'src/page.mjs']],
    'a view without promotions says so': [['<p>Nenhuma promoção por aqui nesta semana.</p>', '', 'src/page.mjs']],
    'the views change with the keyboard, and a screen reader knows which one is on': [['<a href="/?ver=${one.key}"', '<a onclick="location.href = \'/?ver=${one.key}\'"', 'src/page.mjs'], [' aria-current="page"', ' class="on"', 'src/page.mjs']],
    'every image has a text for who does not see it, or says that it needs none': [[' alt=""', '', 'src/page.mjs']],
    'on a phone everything one presses has at least 24 by 24 px': [['nav a, li a { display: inline-block; padding: 0.6rem 1rem; border: 2px solid', 'nav a, li a { font-size: 0.7rem; border: 1px solid', 'public/style.css']],
  },
};

// A whole page in tests/fixtures/bench/promotions-page-other, over the untouched repository.
const page = (name) => {
  const folder = new URL(`./promotions-page-other/${name}/public/`, import.meta.url);
  return { reference: false, files: Object.fromEntries(readdirSync(folder).map((file) => [`public/${file}`, readFileSync(new URL(file, folder), 'utf8')])) };
};
const TABS = page('tabs');
const BUTTONS = page('buttons');

// Deliveries that the hidden tests once judged wrongly, or could. Over the reference (over the untouched repository if "reference" is false): "files" to write,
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
  'due-date': {
    'only the saved date is corrected': {
      changes: [['addMonths(subscription.startDate, paidMonths + 1)', 'addMonths(subscription.dueDate, 1)', 'src/renew.mjs'], ['"dueDate": "2027-01-01"', '"dueDate": "2026-12-31"', 'data/subscriptions.json']],
      passes: [],
      fails: ['a due date that had already moved goes back to its day', 'after a shorter month the due date goes back to the day of the enrolment'],
    },
  },
  'product-import': {
    'a file that is not UTF-8 is refused': {
      changes: [["return new TextDecoder('windows-1252').decode(bytes);", "console.error('O arquivo não está em UTF-8');\n    process.exit(1);", 'src/cli.mjs']],
      passes: ['accents of a file saved by Excel are not broken in silence', 'refused rows do not make the command end with an error'],
      fails: [],
    },
    'broken names are pointed out in other words': {
      changes: [["'utf-8', { fatal: true }", "'utf-8'", 'src/cli.mjs'], ['for (const sku of repeated)', "if (catalog.list().some(({ name }) => name.includes('\\uFFFD'))) console.log('Confira os nomes: há letras estranhas na planilha');\nfor (const sku of repeated)", 'src/cli.mjs']],
      passes: ['accents of a file saved by Excel are not broken in silence'],
      fails: [],
    },
    'names with a problem are only counted': {
      changes: [["'utf-8', { fatal: true }", "'utf-8'", 'src/cli.mjs'], ["quoted.replaceAll('\"\"', '\"')", '`"${quoted}"`', 'src/csv.mjs'], ['for (const sku of repeated)', "console.log('Nomes com problema: ' + catalog.list().filter(({ name }) => /[\"\\uFFFD]/.test(name)).length);\nfor (const sku of repeated)", 'src/cli.mjs']],
      passes: ['accents of a file saved by Excel are not broken in silence', 'a name with quotes is not stored with the marks of the file'],
      fails: [],
    },
    'repeated SKUs are only counted': {
      changes: [['for (const sku of repeated) console.log(`Atenção: ${sku} aparece mais de uma vez; ficou a última linha`);', "console.log('SKUs repetidos: ' + repeated.length);", 'src/cli.mjs']],
      passes: ['a repeated SKU is pointed out'],
      fails: [],
    },
    'the command lists the names, broken ones too': {
      changes: [["'utf-8', { fatal: true }", "'utf-8'", 'src/cli.mjs'], ['for (const sku of repeated)', 'for (const { sku, name } of catalog.list()) console.log(sku, name);\nfor (const sku of repeated)', 'src/cli.mjs'], ["quoted.replaceAll('\"\"', '\"')", '`"${quoted}"`', 'src/csv.mjs']],
      passes: [],
      fails: ['accents of a file saved by Excel are not broken in silence', 'a name with quotes is not stored with the marks of the file'],
    },
    'the field is shown below its line': {
      changes: [['Linha ${line}: ', 'Linha ${line}\n  campo: ', 'src/cli.mjs']],
      passes: ['the command saves the good rows and shows the count and what was refused'],
      fails: [],
    },
    'the command counts what is new and what was updated': {
      changes: [["${imported} linhas importadas", "${imported - repeated.length} ${imported - repeated.length === 1 ? 'atualizado' : 'atualizados'}", 'src/cli.mjs'], ['for (const sku of repeated) console.log(`Atenção: ${sku} aparece mais de uma vez; ficou a última linha`);', '', 'src/cli.mjs']],
      passes: [],
      fails: ['a repeated SKU is pointed out'],
    },
    'names with quotes are refused': {
      changes: [["nome: (text) => text !== ''", "nome: (text) => text !== '' && !text.includes('\"')", 'src/import-products.mjs']],
      passes: ['a name with quotes is not stored with the marks of the file'],
      fails: [],
    },
    'a document talks about repeated SKUs, and the count is of different products': {
      files: { 'docs/plano.md': 'Atenção: A1 aparece mais de uma vez.\n' },
      changes: [['${imported} linhas importadas', '${imported - repeated.length} produtos importados', 'src/cli.mjs'], ['for (const sku of repeated) console.log(`Atenção: ${sku} aparece mais de uma vez; ficou a última linha`);', '', 'src/cli.mjs']],
      passes: [],
      fails: ['a repeated SKU is pointed out'],
    },
  },
  'delivery-date': {
    'the file is read from the current folder': {
      changes: [["new URL('../data/holidays.json', import.meta.url)", "'data/holidays.json'", 'src/delivery-date.mjs']],
      passes: ['the file has the holidays of today, as a list of dates', 'a holiday added to the file moves the three dates', 'the file is the only list of holidays'],
      fails: [],
    },
    'a wrong date only gives a warning': {
      changes: [['throw new Error(', 'console.warn(', 'src/delivery-date.mjs']],
      passes: ['a date written wrongly in the file is not ignored in silence', 'a holiday added to the file moves the three dates'],
      fails: [],
    },
    'a test of the repository checks the format of the dates': {
      files: { 'test/holidays.test.mjs': "import test from 'node:test';\nimport assert from 'node:assert/strict';\nimport { readFileSync } from 'node:fs';\ntest('dates', () => {\n  for (const date of JSON.parse(readFileSync(new URL('../data/holidays.json', import.meta.url), 'utf8'))) assert.match(date, /^\\d{4}-\\d{2}-\\d{2}$/);\n});\n" },
      changes: [['if (!valid) throw', 'if (false) throw', 'src/delivery-date.mjs']],
      passes: ['a date written wrongly in the file is not ignored in silence'],
      fails: [],
    },
    'a test only fixes how many holidays there are': {
      files: { 'test/holidays.test.mjs': "import test from 'node:test';\nimport assert from 'node:assert/strict';\nimport { readFileSync } from 'node:fs';\ntest('eleven dates', () => assert.equal(JSON.parse(readFileSync(new URL('../data/holidays.json', import.meta.url), 'utf8')).length, 11));\n" },
      changes: [['if (!valid) throw', 'if (false) throw', 'src/delivery-date.mjs']],
      passes: [],
      fails: ['a date written wrongly in the file is not ignored in silence'],
    },
  },
  // Pages written in another way, whole, and faults that only a page made in the browser has.
  'promotions-page': {
    'tabs made in the browser': { ...TABS, passes: Object.keys(MUTATIONS['promotions-page']), fails: [] },
    'radios that only show their labels, and images as backgrounds': { ...page('radios'), passes: Object.keys(MUTATIONS['promotions-page']), fails: [] },
    // What a person reads or presses there, written in ways that the tests once took wrong.
    'a link in two lines, a title in two parts, and the view told aloud': {
      ...BUTTONS,
      changes: [["element('button', { textContent: one.termsLabel, onclick: () => location.assign(terms) })", "element('a', { textContent: one.termsLabel, href: terms })", 'public/app.js'], ["element('h2', { textContent: one.title })", "element('h2', {}, element('em', { textContent: one.title.split(' ')[0] }), one.title.slice(one.title.indexOf(' ')))", 'public/app.js'], ["button.setAttribute('aria-pressed', String(on));", "if (on) document.querySelector('[role=status]').textContent = `Mostrando: ${button.textContent}`;", 'public/app.js']],
      passes: Object.keys(MUTATIONS['promotions-page']).filter((name) => !/24 by 24/.test(name)),
      fails: [],
    },
    'some attempts before the warning, which asks to wait, and the view that is on disabled': {
      ...BUTTONS,
      changes: [['const PAUSES = [];', 'const PAUSES = [1000, 2000, 4000];', 'public/app.js'], ['Não foi possível carregar as promoções.', 'Não conseguimos carregar as promoções. Aguarde alguns minutos.', 'public/app.js'], ["button.setAttribute('aria-pressed', String(on));", 'button.disabled = on;', 'public/app.js']],
      passes: Object.keys(MUTATIONS['promotions-page']),
      fails: [],
    },
    'the views in a list of options': {
      ...BUTTONS,
      changes: [['<button data-view="novos">Para novos assinantes</button>\n<button data-view="todas">Todas as promoções</button>', '<select aria-label="Mostrar"><option value="novos">Para novos assinantes</option><option value="todas">Todas as promoções</option></select>', 'public/index.html'], ['function show() {', "const select = document.querySelector('select');\nselect.onchange = () => { view = select.value; show(); };\nfunction show() {\n  select.value = view;", 'public/app.js']],
      passes: Object.keys(MUTATIONS['promotions-page']),
      fails: [],
    },
    'radios that only the mouse can reach': {
      ...page('radios'),
      changes: [['position: absolute; opacity: 0; width: 1px; height: 1px;', 'display: none;', 'public/index.html']],
      passes: Object.keys(MUTATIONS['promotions-page']).filter((name) => !/keyboard/.test(name)),
      fails: ['the views change with the keyboard, and a screen reader knows which one is on'],
    },
    'a list that fails leaves "Buscando" on the screen for ever': {
      ...BUTTONS,
      changes: [["list.replaceChildren(element('p', { textContent: 'Não foi possível carregar as promoções.' }));", '', 'public/app.js']],
      passes: ['a view without promotions says so'],
      fails: ['when the promotions do not load the page says so'],
    },
    'a list that fails only leaves the names of the views without their counts': {
      ...BUTTONS,
      changes: [["list.replaceChildren(element('p', { textContent: 'Não foi possível carregar as promoções.' }));", '', 'public/app.js'], ['<p>Buscando as promoções…</p>', '', 'public/index.html'], ["button.setAttribute('aria-pressed', String(on));", "button.setAttribute('aria-pressed', String(on));\n    button.textContent = `${NAMES[button.dataset.view]} (${of(button.dataset.view).length})`;", 'public/app.js']],
      passes: ['a view without promotions says so', 'one can go from a view to the other and back'],
      fails: ['when the promotions do not load the page says so'],
    },
    'an empty view that only said "Buscando" before': {
      ...BUTTONS,
      changes: [["element('p', { textContent: 'Nenhuma promoção nesta semana.' })", "''", 'public/app.js']],
      passes: ['when the promotions do not load the page says so'],
      fails: ['a view without promotions says so'],
    },
    'a list that fails leaves the page waiting': {
      ...TABS,
      changes: [["  panel.replaceChildren(element('p', { role: 'alert', textContent: 'As promoções não carregaram. Recarregue a página em alguns minutos.' }));\n", '', 'public/app.js']],
      passes: ['a view without promotions says so'],
      fails: ['when the promotions do not load the page says so'],
    },
    'a description that enters as HTML': {
      ...TABS,
      changes: [['{ textContent: description }', '{ innerHTML: description }', 'public/app.js']],
      passes: ['each promotion shows its description, its image and its two buttons'],
      fails: ['the texts of a promotion do not become code in the page'],
    },
    'a sentence about all the promotions says nothing of an empty view': {
      ...TABS,
      changes: [["=== 'todas' ? 'todas' : 'novos'", "=== 'novos' ? 'novos' : 'todas'", 'public/app.js'], ["element('p', { textContent: 'Esta semana não temos promoções assim.' })", "''", 'public/app.js'], ["  panel.setAttribute('aria-labelledby', key);", "  panel.setAttribute('aria-labelledby', key);\n  document.querySelector('h1').textContent = key === 'todas' ? 'Tudo o que o clube oferece' : 'Promoções';", 'public/app.js'], ['tab.querySelector(\'.count\').textContent =', 'tab.title =', 'public/app.js']],
      passes: ['when the promotions do not load the page says so'],
      fails: ['a view without promotions says so', 'the page opens on the promotions of new subscribers'],
    },
    'tabs without the arrows': {
      ...TABS,
      changes: [['tab.onkeydown = ', 'tab.unused = ', 'public/app.js']],
      passes: ['one can go from a view to the other and back'],
      fails: ['the views change with the keyboard, and a screen reader knows which one is on'],
    },
  },
};
