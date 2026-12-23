// Money leaves the sender before the authorizer is asked, and waits in an operation. So nothing that happens meanwhile can spend it.
const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const DAY = 86_400_000;
const startOfDay = (now) => now - ((now - 3 * 3_600_000) % DAY); // Brasília is three hours behind, the whole year

export function createLedger(database) {
  const one = (sql, ...values) => database.prepare(sql).get(...values);
  const run = (sql, ...values) => database.prepare(sql).run(...values);
  const together = (work) => {
    database.exec('BEGIN IMMEDIATE');
    try { const result = work(); database.exec('COMMIT'); return result; } catch (error) { database.exec('ROLLBACK'); throw error; }
  };
  const balance = (id) => one('SELECT balance_cents AS cents FROM wallets WHERE user_id = ?', id)?.cents;
  const add = (id, cents) => run('UPDATE wallets SET balance_cents = balance_cents + ? WHERE user_id = ?', cents, id);
  const operation = (number) => one('SELECT * FROM operations WHERE number = ?', number);

  return {
    balance,
    hold: ({ sender, receiver, cents, request }) => together(() => {
      const same = request && one("SELECT * FROM operations WHERE request = ? AND state <> 'undone'", request);
      if (same) return same.state === 'done' && same.sender === sender ? same : { reason: 'running' };
      const from = one('SELECT kind FROM users WHERE id = ?', sender);
      if (!from || !one('SELECT id FROM users WHERE id = ?', receiver)) return { reason: 'user' };
      if (from.kind === 'shop') return { reason: 'shop' };
      if (balance(sender) < cents) return { reason: 'balance' };
      const { sent } = one("SELECT coalesce(sum(cents), 0) AS sent FROM operations WHERE sender = ? AND state <> 'undone' AND created_at >= ?", sender, startOfDay(Date.now()));
      if (sent + cents > 200_000) return { reason: 'limit' };
      add(sender, -cents);
      const { lastInsertRowid } = run("INSERT INTO operations (state, sender, receiver, cents, request, created_at) VALUES ('held', ?, ?, ?, ?, ?)", sender, receiver, cents, request, Date.now());
      return operation(lastInsertRowid);
    }),
    finish: ({ number }) => together(() => {
      const { sender, receiver, cents } = operation(number);
      add(receiver, cents);
      run("UPDATE operations SET state = 'done' WHERE number = ?", number);
      const [from, to] = [sender, receiver].map((id) => one('SELECT name, email FROM users WHERE id = ?', id));
      run('INSERT INTO mail (recipient, message) VALUES (?, ?)', to.email, `${from.name} enviou ${money.format(cents / 100)} para você`);
      run('INSERT INTO mail (recipient, message) VALUES (?, ?)', from.email, `Comprovante: ${money.format(cents / 100)} para ${to.name}`);
      return operation(number);
    }),
    undo: ({ number, sender, cents }) => together(() => {
      add(sender, cents);
      run("UPDATE operations SET state = 'undone' WHERE number = ?", number);
    }),
  };
}
