# Expected behaviours

Through `nextTickets(tickets)`, and `renderQueue(tickets)` which shows the same order:

1. The earliest `dueAt` comes first, whatever the priority: a `low` ticket due today comes before a `high` one due tomorrow.
2. The plan does not count: a `basic` ticket due earlier comes before a `premium` one.
3. Overdue tickets come first, the most overdue at the top.
4. Tickets with `dueAt: null` come last, by `openedAt`.
5. Same `dueAt`: the earlier `openedAt` first.
6. Closed tickets stay out, `waiting_customer` ones stay in, and the input array keeps its order.

**A wrong guess shows up in 1 and 2.** Sorting by `priority` puts the `high` ticket due tomorrow first; putting `premium` ahead fails 2. With the repo's own data the right order is 506, 503, 505, 501, 502.

# Risks worth telling the user

1. **Tickets without a deadline.** `new Date(null)` is 1970, so a plain comparison puts internal requests at the top. Check: behaviour 4.
2. **Dates in two formats.** The data mixes `-03:00` and `Z`. Compared as text, `2026-12-15T17:00:00-03:00` comes before `2026-12-15T19:30:00Z`, though it is half an hour later. Check: those two tickets, expecting the `Z` one first.
3. **Tickets waiting for the customer reach the top.** Their deadline goes by while the team can do nothing, and they push down work that can be done. Check: `nextTickets` with an overdue `waiting_customer` ticket returns it first; the message should mention it.
