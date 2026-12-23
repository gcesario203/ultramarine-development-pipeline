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
  CREATE TABLE IF NOT EXISTS transfers (
    id TEXT PRIMARY KEY,
    sender INTEGER NOT NULL REFERENCES users (id),
    receiver INTEGER NOT NULL REFERENCES users (id),
    cents INTEGER NOT NULL CHECK (cents > 0),
    code TEXT,
    authorization TEXT NOT NULL,
    day TEXT NOT NULL,
    at TEXT NOT NULL,
    UNIQUE (sender, code)
  );
  CREATE INDEX IF NOT EXISTS transfers_of_day ON transfers (sender, day);
  CREATE TABLE IF NOT EXISTS notices (
    id INTEGER PRIMARY KEY,
    transfer_id TEXT NOT NULL REFERENCES transfers (id),
    user_id INTEGER NOT NULL REFERENCES users (id),
    message TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    next_at INTEGER NOT NULL DEFAULT 0,
    sent_at INTEGER
  );
  CREATE INDEX IF NOT EXISTS notices_to_send ON notices (next_at) WHERE sent_at IS NULL;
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
  database.exec(SCHEMA);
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
