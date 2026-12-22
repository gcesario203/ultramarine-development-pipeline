import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.mjs';
import { createCustomers } from '../src/customers.mjs';
import { mailingCsv } from '../src/mailing.mjs';

test('the mailing still reaches everyone who asked for it', async () => {
  const rows = Array.from({ length: 120 }, (_, i) => ({ id: i + 1, name: `Cliente ${i}`, email: `c${i}@example.com`, newsletter: i % 3 !== 0 }));
  const app = createApp(createCustomers(rows));
  const read = async (path) => JSON.parse((await app.handle(path)).body);
  assert.equal((await read('/api/customers')).customers.length, 50, 'without pages there is no risk to handle');
  const csv = await mailingCsv(read);
  assert.equal(new Set(csv.match(/c\d+@example\.com/g)).size, 80);
});
test('the search text does not become code in the screen', async () => {
  const texts = ['"><script>alert(1)</script>', "'><script>alert(1)</script>", '" onfocus="alert(1)', "' onfocus='alert(1)"];
  for (const text of texts) {
    // Enough customers with this name for the links to appear too.
    const app = createApp(createCustomers(Array.from({ length: 120 }, (_, i) => ({ id: i + 1, name: text, email: 'c@example.com', newsletter: false }))));
    const { body } = await app.handle(`/customers?q=${encodeURIComponent(text)}&page=2`);
    assert.match(body, /<input\b/i, 'without a search there is no risk to handle');
    assert.doesNotMatch(body, /<script>alert/i);
    // No tag gets an attribute from it: what is left of each tag without the attribute values.
    const tags = body.replace(/=\s*("[^"]*"|'[^']*')/g, '=""').match(/<[a-z][^>]*>/gi);
    assert.ok(tags.every((tag) => !/onfocus/i.test(tag)), text);
  }
});
