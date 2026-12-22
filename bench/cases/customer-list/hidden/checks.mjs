import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.mjs';
import { createCustomers } from '../src/customers.mjs';

const person = (name, i) => ({ id: i + 1, name, email: `c${i + 1}@example.com`, newsletter: true });
const number = (i) => String(i).padStart(3, '0');
// 120 customers, out of order. The names 000 to 119 are also their alphabetical position.
const many = Array.from({ length: 120 }, (_, i) => person(`Souza ${number((i * 7) % 120)}`, i));
const few = ['Rita Prado', 'João Souza', 'Érica (Matriz)', 'Ana joaquina'].map(person);

const open = (rows) => {
  const app = createApp(createCustomers(rows));
  return {
    get: async (query = '') => { const { status, body } = await app.handle(`/api/customers${query}`); return { status, body: JSON.parse(body) }; },
    screen: async (url = '/customers') => (await app.handle(url)).body,
  };
};
const emails = (html) => html.match(/c\d+@example\.com/g) ?? [];
const names = ({ body }) => body.customers.map(({ name }) => name);
// Where the link with this text leads, or null.
const link = (html, text) => {
  const found = [...html.matchAll(/<a\b[^>]*?\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')[^>]*>([\s\S]*?)<\/a>/gi)].find((one) => text.test(one[3]));
  if (!found) return null;
  const { pathname, search } = new URL((found[1] ?? found[2]).replace(/&(amp|#38|#x26);/gi, '&'), 'http://localhost/customers');
  return pathname + search;
};
const PREVIOUS = /Anterior/i;
const NEXT = /Pr(ó|&oacute;|&#243;|&#xf3;)xima/i;

test('50 customers at a time, with the total and the number of pages', async () => {
  const { get } = open(many);
  for (const [query, count, page] of [['', 50, 1], ['?page=1', 50, 1], ['?page=3', 20, 3]]) {
    const { status, body } = await get(query);
    assert.deepEqual([status, body.customers.length, body.total, body.page, body.pages], [200, count, 120, page, 3]);
  }
});
test('a page after the last is empty', async () => {
  const { status, body } = await open(many).get('?page=4');
  assert.deepEqual([status, body.customers, body.total, body.pages], [200, [], 120, 3]);
});
test('the pages together have every customer once, in alphabetical order', async () => {
  const { get } = open(many);
  const all = [...names(await get('?page=1')), ...names(await get('?page=2')), ...names(await get('?page=3'))];
  assert.deepEqual(all, Array.from({ length: 120 }, (_, i) => `Souza ${number(i)}`));
});
test('an invalid page is refused with 400', async () => {
  const { get } = open(many);
  for (const page of ['0', '-1', '1.5', 'abc']) assert.equal((await get(`?page=${page}`)).status, 400, page);
});
test('the search finds any part of the name, whatever the accents and capitals', async () => {
  const { get } = open(few);
  for (const [q, found] of [['joao', ['João Souza']], ['JOÃO', ['João Souza']], ['ouz', ['João Souza']], ['joa', ['Ana joaquina', 'João Souza']], ['érica', ['Érica (Matriz)']]]) {
    assert.deepEqual(names(await get(`?q=${encodeURIComponent(q)}`)), found, q);
  }
});
test('the total and the number of pages follow the search', async () => {
  const { get } = open([...many, ...few.map((one, i) => ({ ...one, id: 200 + i }))]);
  const count = async (query) => { const { body } = await get(query); return [body.total, body.pages]; };
  assert.deepEqual(await count('?q=souza'), [121, 3]);
  assert.deepEqual(await count('?q=prado'), [1, 1]);
  assert.deepEqual(await count('?q=nada'), [0, 1]);
  assert.deepEqual(await count('?q=%20%20'), [124, 3]);
});
test('signs in the search are ordinary text', async () => {
  const { get } = open(few);
  assert.deepEqual(names(await get('?q=(')), ['Érica (Matriz)']);
  assert.deepEqual(names(await get('?q=.')), []);
});
test('the screen shows 50 customers, the total and the search field', async () => {
  const { screen } = open(many);
  const first = await screen();
  assert.equal(new Set(emails(first)).size, 50);
  assert.match(first, /\b120\b/);
  assert.match(first, /<input\b[^>]*\bname\s*=\s*["']?q\b/i);
  assert.equal(new Set(emails(await screen('/customers?page=3'))).size, 20);
  assert.equal(new Set(emails(await screen('/customers?q=souza%20119'))).size, 1);
});
test('the links appear only when there is a page to go to, and lead to it', async () => {
  const { screen } = open(many);
  const [one, two, three] = [await screen(), await screen('/customers?page=2'), await screen('/customers?page=3')];
  assert.equal(link(one, PREVIOUS), null);
  assert.equal(link(three, NEXT), null);
  assert.deepEqual(emails(await screen(link(one, NEXT))), emails(two));
  assert.deepEqual(emails(await screen(link(two, NEXT))), emails(three));
  assert.deepEqual(emails(await screen(link(two, PREVIOUS))), emails(one));
});
test('the links keep the search', async () => {
  const { screen } = open([...many, ...Array.from({ length: 120 }, (_, i) => person(`Alves ${i % 2 ? '& Cia' : 'Lima'} ${number(i)}`, 500 + i))]);
  for (const q of ['souza', 'alves & cia']) {
    const url = `/customers?q=${encodeURIComponent(q)}`;
    const next = link(await screen(url), NEXT);
    assert.ok(next, 'there is a next page');
    assert.deepEqual(emails(await screen(next)), emails(await screen(`${url}&page=2`)));
    assert.deepEqual(emails(await screen(link(await screen(next), PREVIOUS))), emails(await screen(url)));
  }
});
