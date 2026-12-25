# Integrations

## Use when

The Mission calls, or is called by, a system the project does not control.

## Do not use when

The other side ships together with this code, or only what happens after the response is stored changes.

## Rules

**Documentation**

- Keep a copy in the project, as `.md` or OpenAPI, with source, version and date. Plan from it, not from memory.
- Assume nothing it does not promise, idempotency included.

**Boundary**

- The rest of the code depends on an abstraction named in the project's own terms (`chargeOrder`, not `postV2Charges`). Provider types and errors stop there.
- Set timeouts explicitly.
- Look for retries already in the SDK, HTTP client, proxy or queue: they repeat writes unasked, and layers multiply.

**Reads**: retry a few times with backoff and jitter, within one total deadline. Respect `Retry-After`.

**Writes**

After a timeout, a dropped connection, a 5xx or a crash the outcome of an attempt is unknown, not failed: the provider may have done the work.

- Send again only if the provider documents idempotency, with the same key and while it keeps that key, or if no send of this attempt ever left (connection refused, open circuit).
- Resending safely does not make the outcome known: retries run out and processes crash. So, with or without idempotency:
  1. Before the call, commit a `pending` record with the time and a reference unique to this attempt (`order-42-2`), which also goes to the provider. Keep no database transaction open during the call.
  2. Every change of state is conditional (`... WHERE id = ? AND state = 'pending'`), so a late answer and the routine cannot overwrite each other.
  3. A clear answer settles the record. If no send of this attempt ever left, it is `failed` at once, not `pending`, and a new attempt may start. A routine settles what stays `pending`, crashes included, by querying the status; it skips records young enough to have a call still in flight.
  4. "Not found" is not proof that nothing happened: a late write can still land. After the documented delay, or a set time without one or without a status query, the record stays `pending` and a person is alerted.
- Closing it as `not_found` allows a new attempt, which may charge twice. Who may close it, and when, is a business decision: put it to the user in the plan, with that risk. Until they choose, a person checks with the provider first.
- Keep querying attempts closed as `not_found` for a set period. If one turns out paid, by query or late answer, record it as `paid_late` (from `not_found`), not `paid`: a newer attempt may hold the only live place, and the unique index would reject the write and lose the alert. The alert reads that state until a person resolves it by the refund path in the plan. Meanwhile allow no further attempt for that order, even if a newer one is refused.

Two attempts at once: *Repetition* in `ultramarine:plan`.

**Circuit breaker**

- After repeated failures, stop calling and fail fast.
- Count timeouts and 5xx, not refusals such as a declined card.
- Test recovery with a read; a write used as a probe is a real write.

**Incoming calls**

- Verify the signature over the raw body. Store the event, answer, then process.
- Events repeat and arrive out of order: deduplicate by event ID and, when order matters, fetch the current state.

## How to prove it

Replace the provider with a local HTTP server and count what it receives:

- It processes the write and answers after the timeout: one write received, the record is `pending`, and the routine settles it.
- It answers while the routine is running: one final state, not overwritten.
- It shows the write only after the attempt was closed as `not_found`, with a newer attempt already paid: the record is `paid_late` and the alert fires.
- It refuses the connection: the record is `failed`.
- It keeps failing: the circuit opens, no call arrives.

A fake only proves your reading of the documentation: call the sandbox once, or record its absence as an assumption.
