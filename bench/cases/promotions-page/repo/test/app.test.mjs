import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { createApp } from '../src/app.mjs';

const path = (relative) => fileURLToPath(new URL(relative, import.meta.url));
async function get(t, address, promotionsFile = path('../data/promotions.json')) {
  const server = createServer(createApp({ promotionsFile, publicDir: path('../public') }));
  await new Promise((resolve) => server.listen(0, 'localhost', resolve));
  t.after(() => server.close());
  return fetch(`http://localhost:${server.address().port}${address}`);
}

test('the list of promotions is served as JSON', async (t) => {
  const response = await get(t, '/api/promotions');
  assert.equal(response.status, 200);
  const promotions = await response.json();
  assert.ok(promotions.length > 0);
  assert.equal(typeof promotions[0].position, 'number');
});
test('a list that cannot be read answers 500', async (t) => {
  assert.equal((await get(t, '/api/promotions', path('./none.json'))).status, 500);
});
test('the home page and the images are served', async (t) => {
  assert.match((await get(t, '/')).headers.get('content-type'), /text\/html/);
  assert.equal((await get(t, '/images/kit.svg')).headers.get('content-type'), 'image/svg+xml');
});
