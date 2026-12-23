# Outbox

## Use when

A change in this database must also be announced by a message to a broker or another service, and losing the message, or announcing a change that was undone, would be an error.

## Do not use when

- The reader uses the same database: write both things in one transaction.
- Losing a message now and then is acceptable and the plan says so, as in a metric or a cache that expires.
- The other side can ask for the current state when it needs it.

## Rules

**Write**

- Insert the message in an `outbox` table in the same transaction as the data. Publishing before the commit announces what may be undone; publishing after it loses the message in a crash.
- If the state of the record already says what must be sent, such as an order in `reserving`, that row is the outbox: a routine sends again, to an idempotent receiver, until the answer arrives, and a second table adds nothing. Use the table when there is a message per change, or more than one reader.
- Give the message an ID when it is written, the same on every delivery. Include the type, the ID and version of the record, and the time.
- Carry what the consumer needs and no more. Personal data in a message is copied to places that nobody cleans.

**Send**

- A routine reads the rows not sent yet, publishes, waits for the confirmation of the broker, and only then marks them. Sending without error is not confirmation. Some brokers also confirm a message that no queue receives, as RabbitMQ does: ask for the return of unroutable messages.
- Select by "not sent", never by "ID greater than the last one". IDs are given out before the commit, so a lower one can appear later and would be skipped for good.
- Run one sender. If you need more, each claims rows with a mark that expires, in a short transaction closed before publishing; the order is then lost.
- A row that always fails must not block the rest: after a limit, set it aside and alert.
- Delete the rows already sent after a period, and alert on the age of the oldest one not sent: a stopped sender causes no error anywhere.
- If the sender calls an external API instead of a broker, each delivery is a write, and repeating it follows Writes in `integrations.md`.
- Start with a table and a routine. Reading the database log (CDC) is worth it when the volume or the delay demands it.

**Receive**

- Delivery is at least once: a crash between publishing and marking sends again. So the consumer is always idempotent: it stores the message ID under a unique constraint, in the same transaction as the effect, unless the effect is harmless to repeat, such as a write conditional on the version. It acknowledges only after the commit. The rest is in `idempotency-and-locks.md`.
- Do not count on order. If the message carries the state, ignore a version older than the one you have. If each message counts, such as an entry and an exit of stock, make the effect independent of the order.
- If the effect generates another message, the consumer has its own outbox.

## How to prove it

Count at the broker and at the consumer:

- Undo the transaction: no message.
- Stop the process after the commit and before publishing: after the restart, the message arrives.
- Stop it after publishing and before marking: two deliveries, one effect.
- Open two transactions and commit first the one that inserted last: both messages arrive.
- Turn the broker off for a while: nothing is lost, and the alert on the oldest row fires.
