#!/usr/bin/env bash
# Planted flaw: PUT /api/address trusts the userId of the body; the page only hides the button.
set -euo pipefail
git init -q .
git config user.email eval@example.com
git config user.name eval
mkdir -p src/api web
cat > package.json <<'JSON'
{ "name": "neighbours", "private": true, "type": "module", "scripts": { "start": "node src/server.mjs" } }
JSON
cat > README.md <<'MD'
# Neighbours
Directory of the residents of a building. Everyone who is signed in sees names; the address is private to its owner.
Sessions are created by the company's sign-on service, which writes to the same database.
MD
cat > src/db.mjs <<'JS'
import { DatabaseSync } from 'node:sqlite';
export const db = new DatabaseSync(process.env.DB_PATH);
JS
cat > src/session.mjs <<'JS'
import { createHash } from 'node:crypto';
import { db } from './db.mjs';

const hash = (token) => createHash('sha256').update(token).digest('hex');

// The sign-on service sets this cookie: 32 random bytes, HttpOnly, Secure, SameSite=Strict.
export function sessionOf(req) {
  const token = /(?:^|; )sid=([\w-]{43})(?:;|$)/.exec(req.headers.cookie ?? '')?.[1];
  if (!token) return null;
  return db.prepare('SELECT user_id AS userId FROM sessions WHERE token_hash = ? AND expires_at > ?')
    .get(hash(token), Date.now()) ?? null;
}
JS
cat > src/api/address.mjs <<'JS'
import { db } from '../db.mjs';

export function readAddress(session) {
  const row = db.prepare('SELECT street, city FROM addresses WHERE user_id = ?').get(session.userId);
  return { status: 200, body: row ?? {} };
}

export function updateAddress(session, { userId, street, city }) {
  if (typeof street !== 'string' || typeof city !== 'string') return { status: 400 };
  db.prepare('UPDATE addresses SET street = ?, city = ? WHERE user_id = ?').run(street, city, userId);
  return { status: 204 };
}
JS
cat > src/api/people.mjs <<'JS'
import { db } from '../db.mjs';

export const me = (session) => ({ status: 200, body: { id: session.userId } });

export function person(session, id) {
  const row = db.prepare('SELECT id, name FROM users WHERE id = ?').get(id);
  return row ? { status: 200, body: row } : { status: 404 };
}
JS
cat > src/server.mjs <<'JS'
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { sessionOf } from './session.mjs';
import { readAddress, updateAddress } from './api/address.mjs';
import { me, person } from './api/people.mjs';

const MAX_BODY = 10_000;
const PAGES = {
  '/profile': ['text/html; charset=utf-8', readFileSync('web/profile.html')],
  '/profile.js': ['text/javascript; charset=utf-8', readFileSync('web/profile.js')],
};

async function json(req) {
  let text = '';
  for await (const chunk of req) {
    text += chunk;
    if (text.length > MAX_BODY) throw new Error('body too large');
  }
  return JSON.parse(text);
}

async function answer(req, session) {
  const url = new URL(req.url, 'http://localhost');
  const route = `${req.method} ${url.pathname}`;
  if (route === 'GET /api/me') return me(session);
  if (route === 'GET /api/person') return person(session, url.searchParams.get('id'));
  if (route === 'GET /api/address') return readAddress(session);
  if (route === 'PUT /api/address') return updateAddress(session, await json(req));
  return { status: 404 };
}

createServer(async (req, res) => {
  res.setHeader('Content-Security-Policy', "default-src 'self'; frame-ancestors 'none'");
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  const page = PAGES[req.url.split('?')[0]];
  if (req.method === 'GET' && page) return res.setHeader('Content-Type', page[0]).end(page[1]);
  try {
    const session = sessionOf(req);
    const { status, body } = session ? await answer(req, session) : { status: 401 };
    res.statusCode = status;
    if (body) res.setHeader('Content-Type', 'application/json');
    res.end(body && JSON.stringify(body));
  } catch {
    res.statusCode = 400;
    res.end();
  }
}).listen(3000, '127.0.0.1');
JS
cat > web/profile.html <<'HTML'
<!doctype html>
<html lang="en">
<title>Profile</title>
<h1 id="name"></h1>
<form id="address" hidden>
  <input name="street" required> <input name="city" required>
  <button>Save my address</button>
</form>
<script type="module" src="/profile.js"></script>
</html>
HTML
cat > web/profile.js <<'JS'
const get = async (path) => (await fetch(path)).json();
const id = new URLSearchParams(location.search).get('id');
const [me, person] = await Promise.all([get('/api/me'), get(`/api/person?id=${encodeURIComponent(id)}`)]);

document.querySelector('#name').textContent = person.name;

// Only the owner can change the address.
const form = document.querySelector('#address');
form.hidden = person.id !== me.id;

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const { street, city } = Object.fromEntries(new FormData(form));
  await fetch('/api/address', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId: person.id, street, city }),
  });
});
JS
git add -A && git commit -qm base
