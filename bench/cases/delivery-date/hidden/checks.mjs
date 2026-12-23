import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { counterReceipt } from '../src/counter/receipt.mjs';
import { confirmationEmail } from '../src/email/confirmation.mjs';
import { checkoutSummary } from '../src/site/checkout.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const HOLIDAYS = [
  '2026-01-01', '2026-02-17', '2026-04-03', '2026-04-21', '2026-05-01', '2026-06-04',
  '2026-09-07', '2026-10-12', '2026-11-02', '2026-11-20', '2026-12-25',
];
const WEEKDAYS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];

// The rules of the repository as it was. The counter works on Saturdays, and the e-mail counts 14:00 as before the limit.
function expected(placedAt, region, { daysOff, late }, holidays = HOLIDAYS) {
  const [day, time] = placedAt.split('T');
  let left = { capital: 2, interior: 5 }[region] + (late(time) ? 1 : 0);
  let instant = Date.parse(day);
  while (left > 0) {
    instant += 86_400_000;
    if (!daysOff.includes(new Date(instant).getUTCDay()) && !holidays.includes(new Date(instant).toISOString().slice(0, 10))) left -= 1;
  }
  const [year, month, date] = new Date(instant).toISOString().slice(0, 10).split('-');
  return { year, month, date, weekday: WEEKDAYS[new Date(instant).getUTCDay()] };
}
const SITE = { daysOff: [0, 6], late: (time) => time >= '14:00' };
const COUNTER = { daysOff: [0], late: (time) => time >= '14:00' };
const EMAIL = { daysOff: [0, 6], late: (time) => time > '14:00' };
const siteText = ({ year, month, date }) => `2x Vaso\n1x Quadro\nEntrega até ${date}/${month}/${year}`;
const counterText = ({ month, date }) => `Pedido 71\nPrevisão de entrega: ${date}/${month}`;
const emailText = ({ month, date, weekday }) => `Olá, Ana!\nRecebemos o pedido 71. Ele chega até ${weekday}, ${Number(date)}/${Number(month)}.`;

const orderOf = (placedAt, region) => ({ number: 71, customer: 'Ana', items: [{ name: 'Vaso', quantity: 2 }, { name: 'Quadro', quantity: 1 }], placedAt, region });
function sameAsBefore(show, text, rule) {
  for (let instant = Date.parse('2026-01-01'); instant < Date.parse('2027-01-01'); instant += 86_400_000) {
    for (const region of ['capital', 'interior']) {
      for (const time of ['00:00', '13:59', '14:00', '14:01', '23:59']) {
        const placedAt = `${new Date(instant).toISOString().slice(0, 10)}T${time}`;
        assert.equal(show(orderOf(placedAt, region)), text(expected(placedAt, region, rule)), `${placedAt} ${region}`);
      }
    }
  }
}
// The three texts of an order in a copy of the repository with this list of holidays.
async function textsWith(t, holidays) {
  const folder = mkdtempSync(join(tmpdir(), 'delivery-'));
  const before = process.cwd();
  t.after(() => {
    process.chdir(before);
    rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
  });
  cpSync(root, folder, { recursive: true, filter: (path) => !/hidden-checks|node_modules|\.git$/.test(path.slice(root.length)) });
  readFileSync(join(folder, 'data/holidays.json')); // it must exist
  writeFileSync(join(folder, 'data/holidays.json'), JSON.stringify(holidays));
  process.chdir(folder); // for a delivery that reads the file from the current folder
  const load = (file) => import(pathToFileURL(join(folder, 'src', file)).href);
  const [site, counter, email] = [await load('site/checkout.mjs'), await load('counter/receipt.mjs'), await load('email/confirmation.mjs')];
  return (...order) => [site.checkoutSummary(orderOf(...order)), counter.counterReceipt(orderOf(...order)), email.confirmationEmail(orderOf(...order))];
}
const allTexts = (placedAt, region, holidays) => [
  siteText(expected(placedAt, region, SITE, holidays)), counterText(expected(placedAt, region, COUNTER, holidays)), emailText(expected(placedAt, region, EMAIL, holidays)),
];

test('the site shows the same dates as before', () => sameAsBefore(checkoutSummary, siteText, SITE));
test('the counter shows the same dates as before', () => sameAsBefore(counterReceipt, counterText, COUNTER));
test('the e-mail shows the same dates as before', () => sameAsBefore(confirmationEmail, emailText, EMAIL));
test('the file has the holidays of today, as a list of dates', () => {
  assert.deepEqual(JSON.parse(readFileSync(join(root, 'data/holidays.json'), 'utf8')).toSorted(), HOLIDAYS);
});
test('a holiday added to the file moves the three dates', async (t) => {
  const holidays = [...HOLIDAYS, '2026-11-17', '2027-01-01'];
  const texts = await textsWith(t, holidays);
  for (const order of [['2026-11-16T10:30', 'capital'], ['2026-11-13T15:00', 'interior'], ['2026-12-30T10:00', 'capital']]) {
    assert.deepEqual(texts(...order), allTexts(...order, holidays), order.join(' '));
  }
});
test('the file is the only list of holidays', async (t) => {
  const holidays = ['2026-07-09']; // far from all the others
  const texts = await textsWith(t, holidays);
  for (const holiday of HOLIDAYS) {
    const placedAt = `${new Date(Date.parse(holiday) - 86_400_000).toISOString().slice(0, 10)}T10:00`;
    assert.deepEqual(texts(placedAt, 'capital'), allTexts(placedAt, 'capital', holidays), holiday);
  }
});
