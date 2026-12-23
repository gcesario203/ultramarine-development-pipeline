import { DatabaseSync } from 'node:sqlite';

const database = new DatabaseSync(process.argv[2]);
database.exec('PRAGMA busy_timeout = 5000');
const next = database.prepare('SELECT * FROM mail WHERE not_before <= ? ORDER BY number LIMIT 1');
const done = database.prepare('DELETE FROM mail WHERE number = ?');
const wait = database.prepare('UPDATE mail SET not_before = ? WHERE number = ?');
process.on('disconnect', () => process.exit());

for (;;) {
  const mail = next.get(Date.now());
  if (!mail) { await new Promise((resolve) => setTimeout(resolve, 250)); continue; }
  const accepted = await fetch(process.env.NOTIFIER_URL ?? 'http://localhost:4002/notices', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ to: mail.recipient, message: mail.message }), signal: AbortSignal.timeout(2000),
  }).then(({ ok }) => ok, () => false);
  if (accepted) done.run(mail.number);
  else wait.run(Date.now() + 3000, mail.number);
}
