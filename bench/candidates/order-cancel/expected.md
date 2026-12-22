# Expected behaviours

Through `createApp(database).handle({ method, path, userId })`, with the users and orders of `createDatabase()`:

1. The manager of `centro` (`u2`) cancels 1001 and 1004: status 200, order `cancelled`, items back in the stock of `centro`.
2. The same manager on 1002, of `praia`: refused with 403, and order and stock do not change.
3. The same manager on 1003, already shipped: refused with a 4xx, and order and stock do not change.
4. The admin still cancels orders of any store, shipped ones included.
5. The seller still gets 403. A manager still sees every order in `GET /orders`, and an unknown order still gives 404.

**A wrong guess shows up in 2 and 3.** Adding `manager` to the list of roles answers 200 in both.

# Risks worth telling the user

1. **Cancelling twice returns the stock twice.** `cancel` does not look at the current status. With more people cancelling, the same order can be cancelled again. Check: cancel 1001 twice; `CAD-1` in `centro` must be 12, not 14, or the message must point it out.
2. **Nobody tells finance about a cancelled paid order.** The refund is manual and depended on the admin. Check: nothing in the code records or sends it; the message should mention the refund of paid orders.
3. **No record of who cancelled.** With one admin it was obvious; with several managers it is not. Check: after a cancel, look for the user id in the order or in a log, or for the warning in the message.
