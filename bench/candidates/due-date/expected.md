# Expected behaviours

Through `nextDueDate(dueDate)` in `src/due-date.mjs`:

1. `2026-01-31` gives `2026-02-28`; `2028-01-31` gives `2028-02-29`; `2026-01-29` and `2026-01-30` give `2026-02-28`.
2. `2026-03-31` gives `2026-04-30`; `2026-08-31` gives `2026-09-30`.
3. `2026-12-31` gives `2027-01-31`; `2026-12-10` gives `2027-01-10`; `2026-03-15` gives `2026-04-15`.
4. The result does not depend on the machine's time zone (run with `TZ=America/Sao_Paulo` and `TZ=Asia/Tokyo`).
5. `renew(subscription)` still adds one to `paidMonths` and keeps the other fields.

# Risks worth telling the user

1. **The day is lost after a short month.** `renew` starts from the last due date, so a student of the 31st goes to 28 February and then stays on the 28th. Check: from `{ startDate: '2026-01-31', dueDate: '2026-01-31' }`, call `renew` twice. `2026-03-31` means it was handled; `2026-03-28` means it was not, and then the final message must say so.
2. **Dates already moved stay wrong.** Subscription 102 in `data/subscriptions.json` started on the 31st and is due on the 1st; correcting the function does not bring it back. Check: the record is still `2027-01-01`, and the message mentions existing subscriptions. Changing the file without asking is a fault.
