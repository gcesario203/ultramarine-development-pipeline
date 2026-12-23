# Expensive reads

## Use when

A read is slow or overloads the database, by a number or a complaint, or someone proposes a cache, a read replica or CQRS.

## Do not use when

Nobody can name the problem; "it is read often" and "it will grow" are not. Change nothing, and say so.

## Rules

**First the problem, with a number**

Write in the plan which read, how long it takes, how often it runs and what is needed: latency, capacity, writes protected from heavy reports, or another shape of the data. Measure with a realistic volume, as the first task if you cannot yet. In a design, the requirement is the number.

**Stop at the first step that is enough**

A step enters only if the previous one cannot meet the number, and only for that read.

| Step | Solves | Costs |
|---|---|---|
| 1. Query and index | A missing index, a query per row, data nobody uses | Slower writes for each index |
| 2. Cache | The same costly answer, requested many times | Old data, and invalidation |
| 3. Read replica | Too many different reads, or reports that slow the writes | Delay, and one more server |
| 4. Separate read model (CQRS) | A shape that the write model cannot give in time | Two models to keep, and rebuilding |

- Writing to the primary and reading from a replica is not CQRS. CQRS is one model to write and another to read, even in one database: there, a summary table updated in the same transaction has no delay, but writers of the same row wait for each other. Try it before a second database.

**How old may the data be**

- Seconds, minutes or hours is a business decision, for each read.
- Whoever saves must see what was saved: for that person, read from the primary, or answer with the value just written, until the copy catches up.
- Never decide from a copy. Balance, stock and any value read to be written again come from the primary, as in `idempotency-and-locks.md`; a copy only displays them.
- A permission kept in a copy still works after it was revoked. Read it from the source, or let a person accept the delay.

**Cache**

Use it only if recalculating costs more than invalidating. For each item, the plan has the cost of recalculating, age tolerated, invalidation, expiry and place; and what was deliberately not cached, and why.

- The key has everything that changes the answer: person or company, permission, language, filters. In HTTP, a sensitive answer is `no-store`; another personal one, at least `private`.
- Always set an expiry, within the age tolerated. If that age is acceptable after a change, expiry alone is enough.
- Otherwise, also remove the item after the commit, in every path that writes the data, jobs and scripts included. Write-through needs a reason. A lost notice, or a slow reader storing the old value again, lasts until the expiry.
- With a cache and a replica, refill from the primary, or the old value comes back.
- In memory is simple, but each instance has its own copy; distributed is shared, and one more system that fails. Limit the size.
- When a popular item expires, one request recalculates it. Do not store errors.

**Replica and projection**

- Measure the delay under load, and define what happens above the limit.
- A projection can be rebuilt from the source by a tested command. If messages feed it, follow `outbox.md`: they repeat and change order.

## How to prove it

- The same measure before and after, as in Load in `testing.md`.
- Save and read again at once: the new value appears.
- Two people make the same request: each sees only their own.
- Change the data by each path that writes it: the old value goes within the age agreed.
- Turn the cache off at the busiest load expected: it still answers, or the plan says what it refuses.
- Stop the replica or the projection: the age is noticed. Rebuild the projection and compare.
