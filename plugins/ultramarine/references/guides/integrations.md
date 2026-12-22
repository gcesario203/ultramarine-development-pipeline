# Integrations

## Use when

The Mission adds or changes a call to a system the project does not control, or receives calls from one.

## Do not use when

The other side ships together with this code, or the Mission only touches what happens after the response is stored.

## Rules

**Documentation**

- Keep a copy in the project, as `.md` or OpenAPI, with source, version and date. Plan from it, not from memory.
- Search the copy directly; build a RAG index only if it is too large.
- What it does not promise does not exist: silence about idempotency means there is none.

**Boundary**

- The rest of the code depends on an abstraction named in the project's own terms (`chargeOrder`, not `postV2Charges`). Provider types and errors stop there. Any wiring works.
- Set timeouts explicitly; many clients have none.
- Look for retries that already exist in the SDK, HTTP client, proxy or queue. They repeat writes unasked, and layers multiply.

**Reads**: retry a few times with backoff and jitter, within one total deadline. Respect `Retry-After`.

**Writes**

One attempt may be sent more than once. After a timeout, a dropped connection, a 5xx or a crash its outcome is unknown, not failed: the provider may have done the work.

- Send again only if the provider documents idempotency, with the same key and while it keeps that key, or if no send of this attempt ever left (connection refused, open circuit).
- Idempotency makes resending safe; it does not make the outcome known, because retries run out and processes crash. So, with or without it:
  1. Before the call, commit a `pending` record with the time and a reference unique to this attempt (`order-42-2`), which also goes to the provider. Keep no database transaction open during the call.
  2. Every change of state is conditional (`... WHERE id = ? AND state = 'pending'`), so a late answer and the routine below cannot overwrite each other.
  3. A clear answer settles the record. A routine settles what stays `pending`, crashes included, by querying the status; it skips records young enough to have a call still in flight.
  4. "Not found" is not proof that nothing happened: a late write can still land. After the documented delay, or a set time if there is none or no status query exists, the record stays `pending` and a person is alerted.
- Closing it as `not_found` allows a new attempt, which may charge twice. Who may close it, and after how long, is a business decision: put it to the user in the plan, with that risk. Until they choose otherwise, a person checks with the provider first.
- Keep querying attempts closed as `not_found` for a set period. If one turns out paid, by query or late answer, allow no further attempt for that order, even if a newer one is refused; alert and follow the refund path agreed in the plan.

How to stop two attempts at once is in `idempotency-and-locks.md`.

**Circuit breaker**

- After repeated failures, stop calling for a while and fail fast. It repeats nothing, so it needs no idempotency.
- Count timeouts and 5xx, not business refusals such as a declined card.
- Test recovery with a read where possible; a write used as a probe is a real write.

**Incoming calls**

- Verify the signature over the raw body. Store the event, answer, then process.
- Events repeat and arrive out of order: deduplicate by event ID and, when order matters, fetch the current state.

## How to prove it

Use a local HTTP server in place of the provider and count what it receives:

- It processes the write and answers after the timeout: one write received, the record is `pending`, and the routine settles it.
- It answers while the routine is running: one final state, not overwritten.
- It shows the write only after the attempt was closed as `not_found`: the alert fires.
- It keeps failing: the circuit opens and the next call never arrives.

A fake only proves your reading of the documentation. Make one call to the provider's sandbox, or record its absence as an assumption.
