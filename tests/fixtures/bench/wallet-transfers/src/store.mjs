// Every SQL of the transfers. node:sqlite answers at once, so nothing else of this process runs inside `atOnce`.
export function createStore(database) {
  const user = database.prepare('SELECT id, kind, name, balance_cents AS balance FROM users JOIN wallets ON user_id = id WHERE id = ?');
  const sent = database.prepare('SELECT coalesce(sum(cents), 0) AS total FROM transfers WHERE sender = ? AND day = ?');
  const byCode = database.prepare('SELECT id, sender, receiver, cents FROM transfers WHERE sender = ? AND code = ?');
  const change = database.prepare('UPDATE wallets SET balance_cents = balance_cents + ? WHERE user_id = ?');
  const insert = database.prepare('INSERT INTO transfers (id, sender, receiver, cents, code, authorization, day, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  const notice = database.prepare('INSERT INTO notices (transfer_id, user_id, message) VALUES (?, ?, ?)');
  const pending = database.prepare('SELECT notices.id, transfer_id AS transfer, attempts, email, message FROM notices JOIN users ON users.id = user_id WHERE sent_at IS NULL AND next_at <= ? ORDER BY next_at LIMIT 20');
  const sentNotice = database.prepare('UPDATE notices SET sent_at = ? WHERE id = ?');
  const later = database.prepare('UPDATE notices SET attempts = attempts + 1, next_at = ? WHERE id = ?');
  const waiting = database.prepare('SELECT count(*) AS total FROM notices WHERE sent_at IS NULL');

  return {
    user: (id) => user.get(id),
    sentOn: (id, day) => sent.get(id, day).total,
    transferOf: (id, code) => (code ? byCode.get(id, code) : undefined),
    move: ({ id, sender, receiver, cents, code, authorization, day, at }) => {
      change.run(-cents, sender);
      change.run(cents, receiver);
      insert.run(id, sender, receiver, cents, code ?? null, authorization, day, at);
    },
    addNotices: ({ id }, notices) => { for (const one of notices) notice.run(id, one.user, one.message); },
    pendingNotices: (at) => pending.all(at),
    noticeSent: (id, at) => sentNotice.run(at, id),
    noticeLater: (id, at) => later.run(at, id),
    waitingNotices: () => waiting.get().total,
    atOnce: (work) => {
      database.exec('BEGIN IMMEDIATE');
      try {
        const result = work();
        database.exec('COMMIT');
        return result;
      } catch (error) {
        database.exec('ROLLBACK');
        throw error;
      }
    },
  };
}
