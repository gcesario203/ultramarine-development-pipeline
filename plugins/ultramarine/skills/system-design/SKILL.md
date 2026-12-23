---
name: system-design
description: Chooses an architecture of the size of the problem. Use when the user asks to design or compare the architecture of a system or a new part of one, asks how it should scale, or wants such a decision recorded as an ADR. Delivers C4 diagrams, the simplest option against one alternative, and the sign to evolve. Writes no code.
---

# System design

Choose the smallest design that meets the numbers. Speak the user's language.

Write no code and create no file, except the ADR of section 4. If the request only asks to record a decision already made, go straight to that section.

## 1. What is known

Read the request and the project: manifests, README, `docs/ultramarine/recon.md`, the existing ADRs and the code that the design touches. The existing stack is the default. Read only the Guides whose trigger in `${CLAUDE_PLUGIN_ROOT}/references/guides/INDEX.md` matches.

Look for what decides an architecture:

- **Scale**: people, operations at the busiest moment, growth.
- **Data**: volume, how it relates, whether it is personal or money, where it may be kept, any legal retention period.
- **Availability**: how long it may stop, how much data may be lost, whether it must work without a network.
- **Cost**: money per month, who will operate it and what they know.

Ask only what is still unknown and would change the choice: if every answer leads to the same design, assume one and say so. Send once, in one message, at most 5 questions, numbered, each with options and the one you recommend and why, and say that "yes" accepts them all ("sim" in Portuguese). Then wait, without delivering the design. What remains unknown becomes an assumption.

## 2. Choose

Turn the scale into numbers: operations per second at the busiest moment, storage per year. Mark what is an estimate, including any price or product limit that you did not check.

First ask whether something ready or already paid for meets the need; if so, recommend it and build no new system. Otherwise start from what exists or, without it, from one application and one database. Every other piece, such as a second service, queue, cache or replica, enters only if you can name the requirement or number that fails without it.

Compare the simplest option that meets everything with one alternative that a competent person could defend. For both: whether it meets each requirement, what it costs to build and to operate, what happens when a part fails, and how hard it is to leave. Recommend one, and say under which condition the other would win. If a simpler option was rejected, say which requirement it fails.

Only if the design keeps copies of the same data in more than one place, such as a replica, a second region or a device that works offline, apply PACELC to each copy: when the parts cannot talk, does it keep answering or refuse; when they can, does it wait for the other copy or answer with data that may be old. Say what the user would see in each case. A cache is a copy too: for it, settle only how old the data may be. A backup is not. Without copies, do not bring it up.

## 3. Deliver

Answer in the conversation, in this order and briefly:

1. **Recommendation** in two or three sentences.
2. **Numbers and assumptions**: the arithmetic, and what changes if an assumption is wrong.
3. **Context diagram** and **container diagram**, following C4: who uses the system and which systems it talks to; then what runs, its technology, and where data is kept. In an existing system, mark what is new. In C4 a container is something that runs or stores data, not a Docker container.
4. **Comparison** in a table: recommended option and alternative.
5. **Risks** of the chosen design, including access to personal data or money, each with what reduces it.
6. **Signs to evolve**: one to three. Each has a measure, a number, how to measure it with what the design already has, and the next step it justifies. Take the number from a requirement or estimate above, set before the limit to leave time to act.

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

End by asking which option the user approves, and the name of who approves, to record the decision.

## 4. Record the decision

Write an ADR, with the name of who approved, only when a person approved the choice and there was a real alternative. Otherwise say so and create nothing. If the approval came without a name, ask for it and wait; a name found in Git or in the system does not count. "Yes" to the questions of section 1 approves answers, not the design.

Follow the project's own ADRs: folder, numbering, headings, language. Without any, create `docs/adr/0001-<slug>.md` with title, `Approved by: <name>, <YYYY-MM-DD>`, context, decision, discarded alternative and why, and consequences, in the user's language. Include the sign to evolve if one was set. Write only what was said or shown: a reason the person did not give is marked as yours or left out. If an earlier ADR contradicts this one, tell the user and leave it as it is. Do not commit, and say so.

## 5. Build it

Only after the approval, when the user wants to build the design or it belongs to an open Mission, invoke `ultramarine:start` with the decision, the path of the ADR and, if it is uncommitted, that it belongs to this work. Approving a design does not authorize code: the plan still needs its sign-off.
