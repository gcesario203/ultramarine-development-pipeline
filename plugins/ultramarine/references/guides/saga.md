# Saga

## Use when

One business operation changes data in two or more other services or databases that share no transaction, and a later step can fail after an earlier one was committed.

## Do not use when

- Everything is in one database: use a transaction. If both services belong to you and always change together, consider joining them first.
- There is only one call to one external system: `integrations.md` is enough.
- The later steps may fail without undoing anything, such as a notice: send it apart.

## Rules

**Put this table in the plan**

| Step | Changes | Undone by | If the answer never comes | If undoing fails |
|---|---|---|---|---|

Every step has a compensation or, if it cannot be undone, a reconciliation that takes it to the end. An empty cell is a question for the user, not a detail for the execution.

**Order**

1. First the steps that can be undone, starting with the ones most likely to refuse.
2. Then the one that cannot be undone, or costs the most to undo.
3. After it, only steps that will succeed if repeated. From here the saga goes forward, never back.

**State**

- One row per saga: ID, current step, state of each step, reason of the failure. Save it before each send, and change it with a condition on the previous state.
- A routine takes up the sagas that stopped, crashes included. Without it, the state is only a record of the damage.
- Start with an orchestrator: a module and a table in the service that owns the operation. Choose events without a coordinator only for two participants and no compensation. A workflow engine needs a reason of its own.
- Commands and answers by message follow `outbox.md`.

**Steps**

- The key is the saga ID, the step, the action (do or undo) and the attempt, the same on every resend. Without the action, a compensation is dropped as a duplicate of its step. Participants follow `idempotency-and-locks.md`.
- No answer is not a refusal. Do not compensate because of a timeout: settle the step first, as in Writes of `integrations.md`. That holds for your own services too, unless their step and its compensation are both idempotent; then resending is how you settle it.
- A step confirmed after the saga gave up must be undone, not ignored.

**Compensation**

- It is a new action in the business, not a rollback: others have already seen the first one, and a refund appears on the statement. Ask what the customer should see.
- It is idempotent, and may arrive before the step it undoes. The participant then records the cancellation, so that the late step does nothing.
- Undo what this saga did ("release reservation 42"), not to a previous value ("stock = 10"): others changed it in between.
- When it keeps failing, stop after a limit, mark the saga as waiting for a person, and alert someone by name or role.

**What others see meanwhile**

- There is no isolation. Mark the record as in progress (`confirming`), and make the other operations respect that mark, cancellation by the customer included.
- A reservation that expires on its own must be confirmed or extended, by a conditional change, before the step that cannot be undone.

## How to prove it

- For each step, make it refuse, and make it answer after the timeout. For each commit, stop the process right after it and start again.
- In every case the end is one of three: complete, everything undone, or waiting for a person with an alert. Compare the data of all participants, not only the state of the saga.
- Send each compensation twice, and once before its step.
