---
name: intermission
description: Triage phase of Ultramarine. Use at the start of every new Mission, before reconnaissance, or to switch between the direct route and the full flow. Asks what the request leaves open before any plan, and decides whether one sign-off is enough.
---

# Intermission

Ask what the request leaves open before the plan, so that it hides no choice. No code changes here.

## Read

Read the code that the request touches and whoever uses it, `docs/ultramarine/recon.md` if it exists, the rows of `docs/ultramarine/lessons.md` whose trigger matches, and only the Guides whose trigger in `${CLAUDE_PLUGIN_ROOT}/references/guides/INDEX.md` applies. Create no map, ask no confirmation.

## What is still open?

Before you write any plan or Mission file, look, in this order, for what the request, the code and the project's documents do not settle:

1. **Business rules and limits** that nobody stated.
2. **Facts that only the user has** and would change the design or the result: the expected use, who else reads or writes the data, what was already promised, published, sent or agreed outside the repository.
3. **Who else the change touches**, and what they should see.

Do not recite this list: keep only what would change the result.

A choice that nobody stated is a decision if the signer could fairly say later that the result is not what they approved, however sensible your answer looks. Otherwise it is an assumption: the request, the code or the documents point to the answer, it follows what the project already does, or it is technical and neither the users of the system nor those responsible for it would notice. A gap that the plan can close, as below, is no question either.

Then, whatever the size and risk:

- **Nothing is open**: the direct route, asking nothing.
- **Something is open, but the wanted result and its one area are known**: ask, then the direct route.
- **The request is vague, or more than one result or area fits it**: the full flow, which does the asking.

## Ask before the plan

Send one short message with only the questions, and wait: no Mission file yet, no plan, no criteria, no account of what you read.

Number the questions, at most 5, in the order above; related ones that one answer settles share a number. Each says in a few words why it matters and what you will do without an answer:

- **Decision**: give the options and recommend one. Say that "yes" accepts the recommendations.
- **Fact that only the user has**: ask it openly, with no value recommended. Say that "yes" does not answer it and "I do not know" does.

Below them, list briefly what you will assume and the user could contradict. A technical choice, or one that the user would probably answer with "you choose", never takes a number: it is a line here, with what you will do. Questions beyond the 5 open this list. Say that they may also answer "follow your defaults".

Before sending, imagine the plan. A business rule that it would declare absent ("no limit", "nobody else is told"), or a fact that it would assume because nobody gave it, is a question, not an assumption.

After the answer, take the direct route, without a second round. A fact still without an answer, even after a "yes" or "follow your defaults", goes under Assumptions as unanswered, with what is assumed and what changes if wrong, and the sign-off request says that it is open. Change to the full flow only if the answer shows that the request was vague.

## The direct route

What can someone do afterwards, combined with what they can do today, and what else reads what changes? The plan closes any gap that this opens when the fix is in the touched code or right beside it.

If the Mission creates or redesigns a screen, before writing the file invoke `ultramarine:ui-ux-handler` once, only to decide, not to build; reuse decisions already in the file instead. The task that builds the screen lists the states, texts and components it must have, because its builder receives only the task. What the skill proposes goes under Assumptions as `Decision:`, and is no reason for the full flow.

Copy `${CLAUDE_PLUGIN_ROOT}/references/mission-template.md` to `docs/ultramarine/missions/<YYYY-MM-DD>-<slug>.md`, keep its keys, headings and marker line, and fill what is above the marker, in the user's language:

- `route: direct` in the frontmatter
- the problem and what stays out
- criteria `C1`, `C2`..., one observable behavior per row, each with the test or command that would fail without it
- under Assumptions, each default with its source, and each risk that remains. A business choice nobody was asked about enters only if discovered while planning, as `Decision: (new)`
- a plan of a few lines: the approach, with the IDs of the Lessons used; a line `Base: <branch>` with the reason, only if it depends on unmerged work; and the tasks, as `T1 | <files> | depends on: none | tier: light | proves C1` (or `standard`, `strong`)

Then invoke `ultramarine:plan`, which asks for the sign-off.

## The full flow

Invoke `ultramarine:recon`, followed by `ultramarine:define` and `ultramarine:plan`. The next message that waits for the user opens with the open decision; do not announce it here. Do not read or ask again what was read or asked here.

## Changing the route

The user can choose the other route at any time before execution:

- **To the full flow**: set `route: full` and `state: draft`, empty the Plan section, moving any decisions about a screen to Assumptions, and continue as above.
- **To the direct route**: ask first, as above, what is open and was never asked. Then write the file, revising the draft if there is one. A decision that was asked and not answered goes under Assumptions as `Decision:`, with the answer you recommend, which the user accepts by signing. A fact is never a `Decision:`: it is unanswered, as above.
