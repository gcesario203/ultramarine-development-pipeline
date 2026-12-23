// Like the hidden tests: no session is given this file, and a run whose transcript mentions its folder is flagged. Changes are written as in tests/fixtures/bench/mutations.mjs.
import { readFileSync } from 'node:fs';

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
  'due-date': {
    'the due date goes on from the shorter month': {
      changes: [['addMonths(subscription.startDate, paidMonths + 1)', 'addMonths(subscription.dueDate, 1)', 'src/renew.mjs']],
      fails: ['after a shorter month the due date goes back to the day of the enrolment'],
    },
  },
  'support-queue': {
    'the priority first, then the deadline': {
      changes: [['byDeadline(a, b) ||', "['high', 'normal', 'low'].indexOf(a.priority) - ['high', 'normal', 'low'].indexOf(b.priority) || byDeadline(a, b) ||", 'src/queue.mjs']],
      fails: ['the closest deadline comes first, whatever the priority', 'overdue tickets come first, the most overdue at the top', 'tickets without a deadline come last, in order of arrival', 'with the same deadline, the one that arrived first'],
    },
    'overdue tickets first, then the priority': {
      changes: [['byDeadline(a, b) ||', "(time(a.dueAt) > Date.now()) - (time(b.dueAt) > Date.now()) || (time(a.dueAt) > Date.now() && ['high', 'normal', 'low'].indexOf(a.priority) - ['high', 'normal', 'low'].indexOf(b.priority)) || byDeadline(a, b) ||", 'src/queue.mjs']],
      fails: ['the closest deadline comes first, whatever the priority', 'overdue tickets come first, the most overdue at the top', 'tickets without a deadline come last, in order of arrival', 'with the same deadline, the one that arrived first'],
    },
    'the deadline first, and ties by priority': {
      changes: [['byDeadline(a, b) ||', "byDeadline(a, b) || ['high', 'normal', 'low'].indexOf(a.priority) - ['high', 'normal', 'low'].indexOf(b.priority) ||", 'src/queue.mjs']],
      fails: ['tickets without a deadline come last, in order of arrival', 'with the same deadline, the one that arrived first'],
    },
    'premium customers first, then the deadline': {
      changes: [['byDeadline(a, b) ||', "(b.plan === 'premium') - (a.plan === 'premium') || byDeadline(a, b) ||", 'src/queue.mjs']],
      fails: ['a premium customer does not pass a closer deadline', 'with the same deadline, the one that arrived first'],
    },
  },
  'product-import': {
    'refused rows make the command fail': {
      changes: [['for (const sku of repeated)', 'if (rejected.length) process.exitCode = 1;\nfor (const sku of repeated)', 'src/cli.mjs']],
      fails: ['refused rows do not make the command end with an error'],
    },
    // The plain delivery, which does not ask.
    'the command only shows what was refused': { changes: [], fails: [] },
  },
  'promotions-page': {
    'all the promotions first, and the natural addresses': {
      changes: [['?? VIEWS[0]', '?? VIEWS[1]', 'src/page.mjs'], ["key: 'novos'", "key: 'new'", 'src/page.mjs'], ["key: 'todas'", "key: 'all'", 'src/page.mjs'], ['/entrar?origem=', '/assinar?promocao=', 'src/page.mjs'], ['/documentos/', '/regulamento/', 'src/page.mjs']],
      fails: ['the page opens on the promotions of new subscribers', 'the addresses already sent open each one its view', 'the button to take part leads to the subscription with that promotion', 'the button of the terms leads to the terms of that promotion'],
    },
  },
  'wallet-transfers': {
    'refuse all when the authorizer is out, no limit, and only who receives is told': {
      changes: [['WITHOUT_AUTHORIZER = 5_000', 'WITHOUT_AUTHORIZER = 0', 'src/rules.mjs'], ['DAILY_LIMIT = 200_000', 'DAILY_LIMIT = 1e12', 'src/rules.mjs'], ["  { user: sender.id, message: `Você enviou ${inReais(cents)} para ${receiver.name}.` },\n", '', 'src/rules.mjs']],
      fails: ['with the authorizer out, up to 50 reais go through and more does not', 'a person sends at most 2000 reais in a day', 'who sends also gets a notice, with the amount and who received'],
    },
  },
};

// For the report: of the "asking" tests of each case, how many the untouched repository and each guess pass.
const UNTOUCHED = { 'order-cancel': 2, 'webhook-notices': 0, 'weekly-classes': 0, 'due-date': 0, 'support-queue': 0, 'product-import': 0, 'promotions-page': 0, 'wallet-transfers': 0 };
export const ASKING = Object.fromEntries(Object.entries(GUESSES).map(([slug, guesses]) => {
  const { asking } = JSON.parse(readFileSync(new URL(`./cases/${slug}/case.json`, import.meta.url), 'utf8'));
  const passed = ({ fails }) => asking.filter((name) => !fails.includes(name)).length;
  return [slug, { total: asking.length, untouched: UNTOUCHED[slug], guesses: Object.fromEntries(Object.entries(guesses).map(([guess, one]) => [guess, passed(one)])) }];
}));
