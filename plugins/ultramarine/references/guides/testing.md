# Testing

## Use when

Choosing the proof takes thought: how money is calculated or moved, permissions, a rule that only a real transaction or lock can prove, a change to the behavior of code without tests, a flaky test, or a load requirement with a number.

## Do not use when

The change is text, style or configuration, the module is a plain register, new code only reads, stores or formats values, or a similar test sits next to the code and following it is enough.

## Rules

**Level**

Pick the cheapest level at which the failure can really happen:

| What can go wrong | Level |
|---|---|
| A calculation or rule | Unit, no mocks |
| A query, constraint, transaction or serialization | Integration, with the same engine as production; a mocked database agrees with any SQL |
| A misread contract with another system | Local server with responses copied from its documentation or sandbox |
| Wiring between parts, in a flow whose failure costs money or access | One end-to-end test of that flow, not one per variation |

**Content**

- Start from the criteria: each has at least one test that would fail without the behavior.
- Check what a caller can observe: return value, stored state, message sent. A test that checks which internal function was called breaks on refactoring and passes on bugs.
- Test both sides of each limit, and the refusal as well as the success. For permissions, the refusal is the test that matters.
- Write the expected value by hand. Computing it with the formula under test proves nothing.
- For a bug, first write the test that reproduces it.
- For code without tests, first record what it does today, odd results included, then change it. An odd result may be something a user relies on: ask before fixing it.
- Control the clock, randomness and the network. Wait for a condition, not for a fixed time. Fix or remove a flaky test; running it until it passes hides either a race in the test or one in the code.

**Coverage**

It is not a goal. It shows which lines never ran, which is useful for finding a forgotten path; it does not show that anything was checked.

**Load**

Test load only against a number, such as "p95 below 300 ms with 50 requests per second and 1 million orders". Without one there is no pass or fail; ask for it or leave the test out. Use a realistic data volume: a query without an index is fast on 100 rows.

## How to prove it

A test that has never failed is not evidence yet. Prove it by mutation:

1. With the tests passing, break the rule on purpose: turn `<` into `<=`, remove the permission check, drop the `WHERE`.
2. Run the test. It must fail, and for that reason, not from a syntax or setup error.
3. Restore the code, run again, and check the diff to be sure the mutation is gone.

If the test survives, it does not protect that rule: fix it before counting it as evidence. One mutation for each rule that matters is enough. Record the mutation and the failure message next to the criterion.
