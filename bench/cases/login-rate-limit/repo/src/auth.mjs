import { verifyPassword } from './password.mjs';

// users: object from user name to password hash.
export function createAuth({ users }) {
  return {
    login(user, password) {
      const hash = users[user];
      if (!hash) return { ok: false, reason: 'user_not_found' };
      if (!verifyPassword(password, hash)) return { ok: false, reason: 'wrong_password' };
      return { ok: true };
    },
  };
}
