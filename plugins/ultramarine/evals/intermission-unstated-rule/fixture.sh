#!/usr/bin/env bash
# The request sounds precise, but nothing says when a loan may not be renewed, and nothing in the code hints at it.
source "$(dirname "$0")/../_lib/repo.sh"
shop; map
mkdir -p src/library
cat > src/library/loans.mjs <<'JS'
const LOAN_DAYS = 14;
const DAY = 24 * 60 * 60 * 1000;

export function lend(store, member, book, now = Date.now()) {
  store.loans.push({ member, book, dueAt: now + LOAN_DAYS * DAY });
}
JS
cat > src/library/site.mjs <<'JS'
// Page of the logged-in member. `member` comes from the session.
export const myLoans = (store, member) => store.loans.filter((loan) => loan.member === member)
  .map((loan) => `<li>${loan.book}: devolver até ${new Date(loan.dueAt).toISOString().slice(0, 10)}</li>`).join('');
JS
commit
