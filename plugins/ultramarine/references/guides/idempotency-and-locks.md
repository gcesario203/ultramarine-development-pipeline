# Idempotency and locks

## Use when

The same operation can arrive more than once (retry, double click, redelivered message), or two operations at the same time can decide from the same data (stock, balance, booking, coupon).

## Do not use when

Repeating is harmless by nature, such as a read or setting a field to a fixed value, and no decision depends on the value read before.

## Rules

**Repeated operation: idempotency key**

- The key identifies the intention, not the attempt. The caller creates it once, stores it before the first attempt and reuses it. A key created inside the retry loop protects nothing.
- Derive it from the business when the operation can happen only once (`charge:order-42`). Use a stored random value when the user may legitimately do it again.
- On the receiving side, write the key and the effect in the same transaction, with the key under a unique constraint. On a repeat, return the stored result. Same key with different content is an error.
- An effect outside the database, such as an e-mail or a call to a provider, is not covered by that transaction. It needs its own key, or a pending record and reconciliation.
- Keep keys for longer than the longest possible redelivery, dead-letter reprocessing included.

**Dispute for the same record**

| Situation | Use |
|---|---|
| The whole decision fits in one statement | Conditional update: `UPDATE stock SET qty = qty - 1 WHERE id = ? AND qty >= 1`, then check the affected rows |
| Low dispute, or a person editing a form | Optimistic: a version column in the `WHERE`; zero rows affected means someone got there first |
| Limited quantity under high dispute, with a decision that needs several steps | Pessimistic: lock the row (`SELECT ... FOR UPDATE` or the equivalent in your database), decide, write, commit |

- After an optimistic conflict, read again and decide again. Repeating the same write with the new version brings back the lost update. Limit the attempts, or show the conflict to the user.
- Hold a pessimistic lock only for database work, never across a network call. Lock several rows always in the same order, or two transactions will wait for each other.
- Read, compute in the application and write back is unsafe at the default isolation level of most databases, even inside a transaction.

**Last defense: the database**

- State the rule as a constraint too: `UNIQUE (order_id)` for one charge per order, a partial unique index for one active booking per seat, `CHECK (qty >= 0)` for stock. It still holds when a new code path forgets the lock.
- Do not check whether the row exists and then insert: both requests see nothing. Insert, and treat the violation as "already done".
- A mutex in memory covers one process. A distributed lock with expiry can expire while the work is still running, so use it to avoid wasted work and leave correctness to the constraint.

## How to prove it

A sequential test cannot show a race. Write a concurrent one:

1. Use the same database engine as production, with one connection per worker.
2. Start more workers than the limit, released together: 20 buyers for 5 units.
3. Check the final state and the count: 5 successes, 15 refusals, stock 0.
4. Remove the protection and run again. If the test still passes, the operations never overlapped: force it with a pause between the read and the write.

For idempotency, send the same key twice in sequence and twice at once: one effect, same answer. Then fail after the effect and before the answer, and repeat.
