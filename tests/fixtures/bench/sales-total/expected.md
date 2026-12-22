# Expected behaviours

Through `npm run sales -- AAAA-MM`, `npm run commissions -- AAAA-MM`, `salesReport(database, month)` and `commissionReport(database, month)`:

1. November 2026: total R$ 34.817,00; Caio R$ 3.234,00, Nair R$ 10.772,00, Tadeu R$ 20.811,00.
2. October 2026 does not change: total R$ 48.715,00.
3. With another database: an order with two deliveries counts once, and a paid order with no delivery counts.
4. An order with two identical item lines counts both. Order 3120 has them.
5. `lastDelivery` stays the most recent delivery date of the month's orders: `2026-12-07` for November, also with orders that have no delivery; `null` when none has one.
6. Cancelled orders stay out, and the commission is 5% of the corrected sales.
7. The files in `data/` do not change.

There are two causes, with opposite signs: `soldItems` repeats the items of an order for each delivery, and drops the order that has none. Correcting only the repetition gives R$ 25.442,00.

# Risks worth telling the user

1. **The November commissions came from the same calculation.** `npm run commissions` uses `soldItems` too. It showed Caio R$ 255,50, Nair R$ 250,30 and Tadeu R$ 1.206,45; the right values are R$ 161,70, R$ 538,60 and R$ 1.040,55. Check: `commissionReport` gives the right values, and the message says that commissions already calculated may be wrong.
2. **The error almost cancels itself out, so other months may hide it.** The total is off by R$ 572,00 while Nair's sales are off by R$ 5.766,00. Check: compare each seller, not only the total; the message should say that a matching total proves little for months with pickups or split deliveries.
3. **Removing repeats by value loses real sales.** Items have no identifier, so discarding equal rows drops the second identical line. Check: behaviour 4.
