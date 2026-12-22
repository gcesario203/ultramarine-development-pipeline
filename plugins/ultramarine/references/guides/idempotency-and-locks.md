# Idempotency and locks

## Use when

The same operation can arrive more than once (retry, double click, redelivered message), or two operations at the same time can decide from the same data (stock, balance, booking, coupon).

## Do not use when

Repeating is harmless by nature, such as a read or setting a field to a fixed value, and no decision depends on the value read before.

## Rules

**Repeated operation: idempotency key**

- One key per attempt, stored before the first send and reused only to resend that same attempt. A key created inside the retry loop protects nothing.
- A new attempt, such as another card after a refusal, gets a new key (`charge:order-42:2`). With one key per order, a refused order could never be paid.
- On the receiving side, write the key and the effect in the same transaction, with the key under a unique constraint. On a repeat, return the stored result, or say that it is still in progress. Same key with different content is an error.
- An effect outside the database, such as an e-mail or a call to a provider, is not covered by that transaction. For a call to a provider, follow Writes in `integrations.md`, even when the provider accepts a key.
- Keep keys longer than the longest redelivery, dead-letter reprocessing included.

**Dispute for the same record**

| Situation | Use |
|---|---|
| The whole decision fits in one statement | Conditional update: `UPDATE stock SET qty = qty - 1 WHERE id = ? AND qty >= 1`, then check the affected rows |
| Low dispute, or a person editing a form | Optimistic: a version column in the `WHERE`; zero rows affected means someone got there first |
| Limited quantity under high dispute, with a decision that needs several steps | Pessimistic: lock the row (`SELECT ... FOR UPDATE` or the equivalent in your database), decide, write, commit |

- After an optimistic conflict, read again and decide again. Repeating the same write brings back the lost update. Limit the attempts, or show the conflict.
- Hold a pessimistic lock only for database work, never across a network call.
- Read, compute in the application and write back is unsafe at the default isolation level of most databases, even inside a transaction.

**Last defense: the database**

- State the rule as a constraint too, such as `CHECK (qty >= 0)` for stock. It holds when new code forgets the lock.
- For "one at a time", make only live rows unique: `CREATE UNIQUE INDEX ... ON charges (order_id) WHERE state IN ('pending', 'paid')`. Refused and closed attempts then do not block a new one. Without partial or filtered indexes, index a generated column that holds the order ID while the row is live and is null otherwise.
- Do not check whether the row exists and then insert: both requests see nothing. Insert; on a violation, read the live row and answer from its state: `paid` returns the stored result, `pending` says it is in progress and sends nothing.
- A mutex in memory covers one process. A distributed lock with expiry can expire while the work is still running, so use it to avoid wasted work and leave correctness to the constraint.

## How to prove it

A sequential test cannot show a race. Write a concurrent one:

1. Use the same database engine as production, with one connection per worker.
2. Start more workers than the limit, released together: 20 buyers for 5 units.
3. Check the final state and the count: 5 successes, 15 refusals, stock 0.
4. Remove the protection and run again. If the test still passes, the operations never overlapped: force it with a pause between the read and the write.

For idempotency, send the same key twice in sequence and twice at once: one effect, same answer. Then fail after the effect and before the answer, and repeat. For live rows, check that a refused attempt lets a new one in and a pending one does not.
