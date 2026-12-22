# Integrations

## Use when

The Mission adds or changes a call to a system the project does not control, or receives calls from one.

## Do not use when

The other side is a module or service that ships together with this code, or the Mission only touches what happens after the response is already stored.

## Rules

**Documentation**

- Keep a copy in the project, as `.md` or OpenAPI, with source, version and date. Plan from the copy, not from memory: providers change and memory does not.
- Search and read the copy directly. Build a RAG index only if the documentation is too large for that.
- What the documentation does not promise does not exist. Silence about idempotency means there is none.

**Boundary**

- The rest of the code depends on an abstraction named in the project's own terms (`chargeOrder`, not `postV2Charges`). Provider types, status codes and errors stop there. Any way of wiring it works: constructor argument, factory, container.
- Set connection and response timeouts explicitly. Many clients wait forever by default.
- Look for retries that already exist in the SDK, HTTP client, proxy or queue. They repeat writes without anyone deciding it, and retries in several layers multiply.

**Reads**

- Retry a few times, with backoff and jitter, within one total deadline. Respect `Retry-After`.

**Writes**

- Retry only if the provider documents idempotency, and then with the same key on every attempt.
- Otherwise a timeout, a dropped connection or a 5xx is an unknown outcome, not a failure: the provider may have done the work. Do not send again. Instead:
  1. Before the call, commit a `pending` record with a reference of your own that the provider can be asked about. Do not hold a database transaction open during the call.
  2. On a clear answer, store the final state.
  3. On an unknown outcome, leave it `pending`; a separate routine queries the status and reconciles. That routine also picks up records left by a crash.
  4. "Not found" proves nothing until the provider's documented delay has passed. If no delay is documented, or no status query exists, a person decides after a set time.
  5. Reconciliation only reads from the provider. It never sends the write again, not even after "not found": the first one may still land late. Trying again is a new decision, by the customer or an operator, after the first attempt is closed.
- A failure that certainly happened before sending, such as connection refused, is known: nothing was done.

**Circuit breaker**

- It protects both sides when the provider is failing: after repeated failures it stops calling for a while and fails fast. It repeats nothing, so it does not need idempotency; it is useful even where retry is forbidden.
- Count timeouts and 5xx, not business refusals such as a declined card.
- A call rejected by the open circuit was never sent, so its outcome is known. Say what the user sees then.
- Test recovery with a read where possible; a write used as a probe is a real write.

**Incoming calls**

- Verify the signature over the raw body before parsing. Store the event, answer, and process afterwards.
- Expect repeated and out-of-order events: deduplicate by event ID and, when order matters, fetch the current state instead of trusting the sequence.

## How to prove it

Use a local HTTP server in place of the provider and count what it receives:

- It processes the write and answers after the timeout: exactly one write received, the record is `pending`, and reconciliation settles it.
- It keeps failing: the circuit opens and the next call never reaches the server.
- The same event arrives twice: one effect.

A fake shows that the code matches your reading of the documentation, not that the reading is right. Make one call to the provider's sandbox if there is one; if not, record that as an assumption.
