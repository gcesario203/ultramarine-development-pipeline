import { hashPassword, verifyPassword } from './password.mjs';

const LIMIT = 5;
const WINDOW = 60_000;
const DUMMY = hashPassword('nobody');

export function createAuth({ users, now = Date.now }) {
  const attempts = new Map();
  return {
    login(user, password) {
      const recent = (attempts.get(user) ?? []).filter((time) => now() - time < WINDOW);
      attempts.set(user, recent);
      if (recent.length >= LIMIT) return { ok: false, reason: 'too_many_attempts' };
      recent.push(now());
      const known = Object.hasOwn(users, user);
      const right = verifyPassword(password, known ? users[user] : DUMMY);
      if (!known || !right) return { ok: false, reason: 'invalid_credentials' };
      return { ok: true };
    },
  };
}
