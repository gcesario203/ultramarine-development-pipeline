# Development driver

## Use when

The user or the project asks for TDD, BDD or SDD (here, writing the contract before the code), someone from the business will validate the acceptance, or two parts built separately must agree on a contract first.

## Do not use when

The tests of the project already show how to work and nobody asked for anything else: a test for each criterion is enough.

## Rules

**Which one drives what**

| What is uncertain | Driver | What it produces |
|---|---|---|
| Whether the code follows a rule that is already clear | TDD | A test that failed before the code |
| Whether we understood what the business wants | BDD | Scenarios that a named person read and confirmed |
| Whether two parts will fit together | SDD | A contract in the repository, checked against both sides |
| Whether the idea works at all | None yet | A throwaway experiment; keep the answer, delete the code, then choose above |

- Combine them only with a function declared for each in the plan, such as "SDD for the API between app and server, TDD for the calculation". One that has no function stays out.
- State each rule in one place. The same rule as a scenario, as a unit test and in the contract is three things to change.

**TDD**

- One behavior at a time: see the test fail for the expected reason, write the least that passes, then clean up with the tests passing.
- A list of tests written all at once fixes the design before you learn anything.
- When the test is hard to write, change the design, not the test. For what to test and at which level, see `testing.md`.

**BDD**

- The value is in the conversation. If nobody from the business reads the scenarios, write common tests: Gherkin without a reader is one more layer to maintain.
- The criteria of the Mission can be the scenarios. Do not add a tool such as Cucumber unless the project has one or the user asks.
- Write the scenario in the words of the business, with real values and one rule each: "a customer with two overdue invoices cannot order", not "click the button and see the red message".
- Include the refusals and the limits. The business tends to tell only the case that works.

**SDD**

- The contract (OpenAPI, protobuf, a schema of messages) comes before the code of both sides, with examples of errors and of absent fields.
- Generate from it or validate against it, automatically, on both sides. A contract that nothing checks becomes outdated documentation.
- Once someone uses it, change it by adding what is optional. Removing or changing the meaning needs the agreement of both sides and a period with both forms.
- The contract says the shape, not the rules: "the total is never negative" still needs a test.

## How to prove it

- **TDD**: the Log has the failure seen before each rule, with its message.
- **BDD**: the name of who confirmed the scenarios, and when. Without a name, that is an assumption.
- **SDD**: rename a field on one side only. The check of that side must fail without starting the other.
