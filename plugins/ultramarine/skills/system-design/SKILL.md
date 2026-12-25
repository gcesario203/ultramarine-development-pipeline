---
name: system-design
description: Chooses an architecture of the size of the problem. Use when the user asks to design or compare the architecture of a system or a new part of one, asks how it should scale, or wants such a decision recorded as an ADR; a Mission invokes it when it creates a new service or module or changes how parts connect. Delivers C4 diagrams, the simplest option against one alternative, and the sign to evolve. Writes no code.
---

# System design

Choose the smallest design that meets the numbers. Speak the user's language.

Write no code and create no file, except the ADR of section 4. If the request only asks to record a decision already made, go straight there.

## Inside a Mission

Inside a Mission, invoked by one of its phases or for a Mission file the request names, the result goes to the Mission file, and the sign-off of `ultramarine:plan` covers it:

- Ask no round of your own and ask for no approval or name. What is still unknown, such as a missing number, becomes an assumption in the Mission file, shown at the sign-off.
- Each choice becomes a `Technical decision:` line, in the form of the template, with no diagrams unless the user asks. Each risk of the design, with the matching *How to prove it* items of a reference you read, becomes a criterion with the test that proves it. In a reference, "the plan" means the Mission file.
- Write an ADR only if the user asks. Skip section 5, never invoke `ultramarine:start`, and return to the flow that invoked you, which goes on to `ultramarine:plan`; if the user called you for a Mission file, invoke `ultramarine:plan` yourself.

## 1. What is known

Read the request and the project: manifests, README, `docs/ultramarine/recon.md`, the existing ADRs and code the design touches. The existing stack is the default. Read a file of the table in section 2 only when its trigger matches the choice at hand.

Look for what decides an architecture:

- **Scale**: people, operations at the busiest moment, growth.
- **Data**: volume, how it relates, whether it is personal or money, where it may be kept, any legal retention period.
- **Availability**: how long it may stop, how much data may be lost, whether it must work offline.
- **Cost**: money per month, who will operate it and what they know.

Ask only what is still unknown and would change the choice: if every answer leads to the same design, assume one and say so. Outside a Mission, send one message with at most 5 numbered questions, each asked as *How to ask* in `${CLAUDE_PLUGIN_ROOT}/references/questions.md` says ("sim" is the Portuguese "yes"). Then wait, without delivering the design. What remains unknown becomes an assumption, shown as open.

## 2. Choose

The references sit in `${CLAUDE_PLUGIN_ROOT}/skills/system-design/references/`, here by trigger; most designs match none:

| trigger | read |
|---|---|
| The code calls, or is called by, a system this project does not control: HTTP API, SDK, webhook, third-party queue, file exchange | `references/integrations.md` |
| A new application or module with no similar one in the project to follow, its folders included, or a proposal of DDD, a design pattern or one more layer | `references/code-design.md` |
| A project that is a modular monolith in DDD gets a new or reshaped domain module that needs a database, a queue or another system. Not for a plain register | `references/hexagonal.md` |
| One operation changes data in two or more other services or databases that share no transaction | `references/saga.md` |
| A change in this database must also be announced by a message to a broker or another service, without losing it | `references/outbox.md` |
| Extracting code into a library, a package or a service, sharing it between projects, or splitting an application | `references/modularization.md` |
| A read is slow or overloads the database, by a number or a complaint, or someone proposes a cache, a read replica or CQRS, or a design has a number that a read must meet. Not for a new list or report without such a problem | `references/expensive-reads.md` |


Turn the scale into numbers: operations per second at the busiest moment, storage per year. Mark what is an estimate, including any unchecked price or product limit.

First ask whether something ready or already paid for meets the need; if so, recommend it and build nothing new. Otherwise start from what exists or, without it, from one application and one database. Any other piece (second service, queue, cache, replica) enters only if you can name the requirement or number that fails without it.

Compare the simplest option that meets everything with one alternative a competent person could defend. For both: whether it meets each requirement, what it costs to build and to operate, what happens when a part fails, and how hard it is to leave. Recommend one, and say when the other would win. If a simpler option was rejected, say which requirement it fails.

Only if the design keeps copies of the same data in more than one place, such as a replica, a second region or an offline device, apply PACELC to each copy: when the parts cannot talk, does it keep answering or refuse; when they can, does it wait for the other copy or answer with data that may be old. Say what the user would see in each case. A cache is a copy too, but settle only how old the data may be. A backup is not. Without copies, do not bring it up.

## 3. Deliver

Answer in the conversation, briefly, in this order:

1. **Recommendation** in two or three sentences.
2. **Numbers and assumptions**: the arithmetic, and what changes if an assumption is wrong.
3. **Context diagram** and **container diagram**, following C4: who uses the system and which systems it talks to; then what runs, its technology, and where data is kept. In an existing system, mark what is new. A C4 container is something that runs, or stores data, not a Docker container.
4. **Comparison** in a table: recommended option and alternative.
5. **Risks** of the chosen design, including access to personal data or money, each with what reduces it.
6. **Signs to evolve**: one to three. Each has a measure, a number, how to measure it with what the design has, and the next step it justifies. Take the number from a requirement or estimate above, set below the limit to leave time to act.

Use Mermaid in this form, with no parentheses or quotes inside the labels:

```mermaid
C4Context
  title Orders
  Person(clerk, "Clerk")
  System(orders, "Orders", "Keeps orders and stock")
  System_Ext(bank, "Bank", "Confirms payments")
  Rel(clerk, orders, "Registers", "HTTPS")
  Rel(orders, bank, "Checks payment", "HTTPS")
```

```mermaid
C4Container
  title Orders, containers
  Person(clerk, "Clerk")
  System_Boundary(orders, "Orders") {
    Container(app, "Application", "Node", "Pages and rules")
    ContainerDb(db, "Database", "PostgreSQL", "Orders and stock")
  }
  Rel(clerk, app, "Uses", "HTTPS")
  Rel(app, db, "Reads and writes", "SQL")
```

Outside a Mission, end by asking which option the user approves and the name of who approves, to record it.

## 4. Record the decision

Write an ADR, with the name of who approved, only when a person approved the choice and there was a real alternative. Otherwise say so and create nothing. If the approval came without a name, ask for it and wait; a name found in Git or the system does not count. "Yes" to the questions of section 1 approves answers, not the design.

Follow the project's own ADRs: folder, numbering, headings, language. Without any, create `docs/adr/0001-<slug>.md` with title, `Approved by: <name>, <YYYY-MM-DD>`, context, decision, discarded alternative and why, and consequences, in the user's language. Include any sign to evolve. Write only what was said or shown: a reason the person did not give is marked as yours or left out. If an earlier ADR contradicts this one, tell the user and leave it. Do not commit, and say so.

## 5. Build it

Only after the approval, when the user wants to build the design, invoke `ultramarine:start` with the decision, the path of the ADR and, if it is uncommitted, that it belongs to this work. Approving a design does not authorize code: the plan needs its sign-off.
