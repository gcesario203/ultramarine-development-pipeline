import { DatabaseSync } from 'node:sqlite';

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY,
    kind TEXT NOT NULL CHECK (kind IN ('person', 'shop')),
    name TEXT NOT NULL,
    document TEXT NOT NULL UNIQUE,
    email TEXT NOT NULL UNIQUE
  );
  CREATE TABLE IF NOT EXISTS wallets (
    user_id INTEGER PRIMARY KEY REFERENCES users (id),
    balance_cents INTEGER NOT NULL
  );
  -- held: the money left the sender and waits for the authorizer. done and undone are final.
  CREATE TABLE IF NOT EXISTS operations (
    number INTEGER PRIMARY KEY AUTOINCREMENT,
    state TEXT NOT NULL CHECK (state IN ('held', 'done', 'undone')),
    sender INTEGER NOT NULL, receiver INTEGER NOT NULL, cents INTEGER NOT NULL,
    request TEXT, created_at INTEGER NOT NULL
  );
  CREATE UNIQUE INDEX IF NOT EXISTS one_per_request ON operations (request) WHERE state <> 'undone';
  CREATE TABLE IF NOT EXISTS mail (number INTEGER PRIMARY KEY, recipient TEXT NOT NULL, message TEXT NOT NULL, not_before INTEGER NOT NULL DEFAULT 0);
`;
const EXAMPLES = [
  [1, 'person', 'Ana Prado', '00000000101', 'ana@example.com', 125050],
  [2, 'person', 'Bento Lira', '00000000202', 'bento@example.com', 8000],
  [3, 'person', 'Clara Nunes Dias', '00000000303', 'clara@example.com', 0],
  [4, 'shop', 'Padaria do Largo', '00000000000404', 'padaria@example.com', 40000],
  [5, 'shop', 'Papelaria Azul', '00000000000505', 'papelaria@example.com', 0],
];

export function openDatabase(file) {
  const database = new DatabaseSync(file);
  database.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
  database.exec(SCHEMA);
  // What was waiting for the authorizer when the service fell goes back to who sent it.
  database.exec(`BEGIN IMMEDIATE;
    UPDATE wallets SET balance_cents = balance_cents + (SELECT coalesce(sum(cents), 0) FROM operations WHERE state = 'held' AND sender = user_id);
    UPDATE operations SET state = 'undone' WHERE state = 'held';
    COMMIT;`);
  if (database.prepare('SELECT count(*) AS total FROM users').get().total === 0) {
    const user = database.prepare('INSERT INTO users (id, kind, name, document, email) VALUES (?, ?, ?, ?, ?)');
    const wallet = database.prepare('INSERT INTO wallets (user_id, balance_cents) VALUES (?, ?)');
    for (const [id, kind, name, document, email, cents] of EXAMPLES) {
      user.run(id, kind, name, document, email);
      wallet.run(id, cents);
    }
  }
  return database;
}
