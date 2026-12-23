#!/usr/bin/env bash
# An existing system; the request needs sales to go on without a network.
set -euo pipefail
git init -q .
git config user.email eval@example.com
git config user.name eval
mkdir -p src
cat > package.json <<'JSON'
{ "name": "padaria", "private": true, "type": "module", "scripts": { "start": "node src/server.mjs" }, "dependencies": { "pg": "8.13.1" } }
JSON
cat > README.md <<'MD'
# Padaria
Catálogo de produtos das lojas. Node e PostgreSQL, em um servidor na matriz.
MD
cat > src/server.mjs <<'JS'
import { createServer } from 'node:http';
import pg from 'pg';
const pool = new pg.Pool();
createServer(async (req, res) => {
  const { rows } = await pool.query('SELECT id, name, price_cents FROM products ORDER BY name');
  res.setHeader('Content-Type', 'application/json').end(JSON.stringify(rows));
}).listen(3000);
JS
git add -A && git commit -qm base
