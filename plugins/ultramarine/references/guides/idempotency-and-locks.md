# Idempotency and locks

## Use when

The same operation can arrive more than once (retry, double click, redelivery), or two at once can decide from the same data (stock, balance, booking).

## Do not use when

Repeating is harmless by nature, such as a read or setting a field to a fixed value, and no decision depends on the value read before.

## Rules

**Repeated operation: idempotency key**

- The caller creates the key, because only the caller knows whether this is a repeat: the page when the form opens, the producer with the message. A key made on arrival, or inside the retry loop, protects nothing.
- One key per attempt, stored before the first send and reused only to resend that same attempt.
- A new attempt, such as another card after a refusal, gets a new key (`charge:order-42:2`).
- On the receiving side, write the key and the effect in the same transaction, with the key under a unique constraint. On a repeat, return the stored result or "in progress". Same key with different content is an error.
- That transaction does not cover an e-mail or a call to a provider. For the call, follow Writes in `integrations.md`, even when the provider accepts a key.
- Keep keys longer than the longest redelivery, dead-letter reprocessing included.

**Dispute for the same record**

| Situation | Use |
|---|---|
| The whole decision fits in one statement | Conditional update: `UPDATE stock SET qty = qty - 1 WHERE id = ? AND qty >= 1`, then check the affected rows |
| Low dispute, or a person editing a form | Optimistic: a version column in the `WHERE`; zero rows affected means someone got there first |
| Limited quantity under high dispute, with a decision that needs several steps | Pessimistic: lock the row (`SELECT ... FOR UPDATE` or equivalent), decide, write, commit |

- After an optimistic conflict, read again and decide again. Repeating the same write brings back the lost update. Limit the attempts, or show the conflict.
- Hold a pessimistic lock only for database work, never across a network call.
- A transaction that locks several rows takes them always in the same order, such as ascending ID, in every routine that touches them. Otherwise two of them can deadlock; the one the database aborts must run again from the start.
- Read, compute and write back is unsafe at the default isolation level of most databases, even inside a transaction.

**Last defense: the database**

- State the rule as a constraint too, such as `CHECK (qty >= 0)` for stock.
- For "one at a time", make only live rows unique: `CREATE UNIQUE INDEX ... ON charges (order_id) WHERE state IN ('pending', 'paid')`. Refused and closed attempts then do not block a new one; a `paid_late` one does, by a check (see `integrations.md`). Without partial indexes, index a generated column that holds the order ID while the row is live, else null.
- Do not check whether the row exists and then insert: both requests see nothing. Insert; on a violation, answer from the live row: `paid` returns the stored result, `pending` sends nothing.
- A mutex in memory covers one process. A distributed lock can expire while the work still runs: leave correctness to the constraint.

## How to prove it

A sequential test cannot show a race. Write a concurrent one:

1. Use the same database engine as production, with one connection per worker.
2. Release more workers than the limit together: 20 buyers for 5 units.
3. Check the final state and the count: 5 successes, 15 refusals, stock 0.
4. Remove one protection at a time, put it back, then the next. If the test still passes, either another protection covered for it (a constraint violation shows that) or the operations never overlapped: force it with a pause between the read and the write.

For idempotency, send the same key twice in sequence and twice at once: one effect, same answer. Then fail between the effect and the answer, and repeat. A refused attempt must let a new one in; a pending one must not.
