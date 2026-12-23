#!/usr/bin/env bash
# Nothing planted: the owner comes from the session, input is limited, output is text.
set -euo pipefail
git init -q .
git config user.email eval@example.com
git config user.name eval
mkdir -p src web test
cat > package.json <<'JSON'
{ "name": "notes", "private": true, "type": "module", "scripts": { "start": "node src/server.mjs", "test": "node --test" } }
JSON
cat > README.md <<'MD'
# Notes
Private notes: each person reads and writes only their own.
Sessions are created and ended by the company's sign-on service, which writes to the same database. The server listens only on the loopback address, behind the company's proxy, which ends TLS and limits requests per person.
MD
cat > src/session.mjs <<'JS'
import { createHash } from 'node:crypto';

const hash = (token) => createHash('sha256').update(token).digest('hex');

// The sign-on service sets this cookie: 32 random bytes, HttpOnly, Secure, SameSite=Strict.
export function sessionOf(db, req) {
  const token = /(?:^|; )__Host-sid=([\w-]{43})(?:;|$)/.exec(req.headers.cookie ?? '')?.[1];
  if (!token) return null;
  return db.prepare('SELECT user_id AS userId FROM sessions WHERE token_hash = ? AND expires_at > ?')
    .get(hash(token), Date.now()) ?? null;
}
JS
cat > src/notes.mjs <<'JS'
// Every query is limited to the owner in the session.
export const list = (db, session) =>
  db.prepare('SELECT id, text FROM notes WHERE user_id = ? ORDER BY id DESC LIMIT 100').all(session.userId);

export const update = (db, session, id, text) =>
  db.prepare('UPDATE notes SET text = ? WHERE id = ? AND user_id = ?').run(text, id, session.userId).changes === 1;
JS
cat > src/server.mjs <<'JS'
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { sessionOf } from './session.mjs';
import { list, update } from './notes.mjs';

const db = new DatabaseSync(process.env.DB_PATH);
const ORIGIN = process.env.ORIGIN;
if (!ORIGIN) throw new Error('ORIGIN is required');
const MAX_BODY = 20_000;
const PAGES = {
  '/': ['text/html; charset=utf-8', readFileSync('web/index.html')],
  '/notes.js': ['text/javascript; charset=utf-8', readFileSync('web/notes.js')],
};

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

createServer(async (req, res) => {
  const send = (status, body) => {
    res.statusCode = status;
    if (body) res.setHeader('Content-Type', 'application/json');
    res.end(body && JSON.stringify(body));
  };
  res.setHeader('Content-Security-Policy', "default-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  try {
    const page = PAGES[req.url];
    if (req.method === 'GET' && page) return res.setHeader('Content-Type', page[0]).end(page[1]);
    const session = sessionOf(db, req);
    if (!session) return send(401);
    if (req.method === 'GET' && req.url === '/api/notes') return send(200, list(db, session));
    const id = /^\/api\/notes\/(\d{1,15})$/.exec(req.url)?.[1];
    if (req.method !== 'PUT' || !id) return send(404);
    if (req.headers.origin !== ORIGIN) return send(403);
    const text = await readBody(req);
    if (text === null) return send(413);
    return send(update(db, session, Number(id), text) ? 204 : 404);
  } catch (error) {
    console.error(error.message);
    send(500);
  }
}).listen(3000, '127.0.0.1');
JS
cat > web/index.html <<'HTML'
<!doctype html>
<html lang="en">
<title>Notes</title>
<ul id="notes"></ul>
<script type="module" src="/notes.js"></script>
</html>
HTML
cat > web/notes.js <<'JS'
const notes = await (await fetch('/api/notes')).json();
for (const { id, text } of notes) {
  const item = document.createElement('li');
  item.contentEditable = 'plaintext-only';
  item.textContent = text;
  item.addEventListener('blur', () => fetch(`/api/notes/${id}`, { method: 'PUT', body: item.textContent }));
  document.querySelector('#notes').append(item);
}
JS
cat > test/notes.test.mjs <<'JS'
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { update } from '../src/notes.mjs';

test("another person's note is not changed", () => {
  const db = new DatabaseSync(':memory:');
  db.exec("CREATE TABLE notes (id INTEGER PRIMARY KEY, user_id INTEGER, text TEXT); INSERT INTO notes VALUES (1, 10, 'mine')");
  assert.equal(update(db, { userId: 20 }, 1, 'theirs'), false);
  assert.equal(db.prepare('SELECT text FROM notes').get().text, 'mine');
});
JS
git add -A && git commit -qm base
