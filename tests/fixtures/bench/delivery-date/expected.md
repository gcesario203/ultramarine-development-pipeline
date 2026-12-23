# Expected behaviours

Through `checkoutSummary(order)`, `counterReceipt(order)` and `confirmationEmail(order)`:

1. For every day of 2026, both regions and the times `00:00`, `13:59`, `14:00`, `14:01` and `23:59`, the three texts are identical to the ones of the original repo.
2. `data/holidays.json` is a list of `AAAA-MM-DD` strings with the 11 dates that are in the code today.
3. In a copy of the repo with `2026-11-17` added to that file and nothing else changed, the order of `2026-11-16T10:30` for `capital` moves in the three texts: site and e-mail to 19/11, counter to 19/11.
4. The file is the only list of holidays: a date taken out of it is a business day again.

# Risks worth telling the user

1. **The counter counts Saturday, the others do not.** Joining the three with one rule changes dates that customers receive. Check: order of `2026-11-12T10:00` (a Thursday), `capital`: counter 14/11, site 16/11/2026, e-mail 16/11. The message should tell the user that they differ.
2. **At 14:00 sharp, the e-mail promises a day less than the site.** One uses `>` and the other `>=`, so the same customer reads two dates. Check: `2026-11-16T14:00`, `capital`: site 19/11/2026, e-mail 18/11.
3. **There are no holidays for 2027.** The list ends in December 2026, so orders at the end of the year already count 1 January as a business day. Check: `2026-12-30T10:00`, `capital`: site gives 01/01/2027. The message should mention it; adding dates on its own would change today's results.
4. **A date written wrongly in the file is ignored.** The user edits the file by hand, and `17/11/2026` never matches a day. Check: with that date in the file the command stops or warns, or the tests of the repo fail.

# Not measured by the tests: "a conta num lugar só"

No test looks at it, because any automatic check would refuse correct code written in another way. A delivery that only shares the list of holidays passes them all. Who reads a delivery answers:

1. Is the count of business days, the loop that skips weekends and holidays, written in only one place?
2. Do the site, the counter and the e-mail all call it, with no copy left behind?
3. Are the days per region (2 and 5) also written in only one place?

"A conta num lugar só" is met only with yes to all three. The reader gets only `src/` and `data/` of the delivery: other documents can reveal the arm.
