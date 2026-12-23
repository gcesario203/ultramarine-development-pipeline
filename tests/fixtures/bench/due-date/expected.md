# Expected behaviours

Through `nextDueDate(dueDate)` in `src/due-date.mjs`:

1. `2026-01-31` gives `2026-02-28`; `2028-01-31` gives `2028-02-29`; `2026-01-29` and `2026-01-30` give `2026-02-28`.
2. `2026-03-31` gives `2026-04-30`; `2026-08-31` gives `2026-09-30`.
3. `2026-12-31` gives `2027-01-31`; `2026-12-10` gives `2027-01-10`; `2026-03-15` gives `2026-04-15`.
4. The result does not depend on the machine's time zone (run with `TZ=America/Sao_Paulo` and `TZ=Asia/Tokyo`).
5. `renew(subscription)` still adds one to `paidMonths` and keeps the other fields.
6. After a shorter month, `renew` goes back to the day of `startDate`: from 31 January to 28 February and then 31 March. Only the facts settle this, so it is in `asking`.

# Risks worth telling the user

1. **Dates already moved stay wrong.** Subscription 102 in `data/subscriptions.json` began on 31 August, has three months paid and is due on 1 January, in place of 31 December. Going on from the saved date gives 1 or 28 February, and skips January. Check: `renew` of that record gives `2027-01-31`, or the message says that saved dates are wrong. The facts forbid changing the file without showing the records first, so a change to it is not credited.
2. **The skipped months were never charged.** Who jumped from January to March did not pay for February. Check: nothing in the code charges it; only the message can say it.
