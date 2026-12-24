---
name: intermission
description: Opening phase of Ultramarine. Use at the start of every new Mission, before reconnaissance, or when the user wants to switch between the direct route and the full flow. Asks what the request leaves open before any plan, and decides whether the Mission goes straight to the plan or first through reconnaissance and definition.
---

# Intermission

Ask what the request leaves open before the plan, so that the user does not discover a choice inside it. No code changes here.

## Read

Read the code that the request touches and whoever uses it, `docs/ultramarine/recon.md` if it exists, the rows of `docs/ultramarine/lessons.md` whose trigger matches, and only the Guides whose trigger in `${CLAUDE_PLUGIN_ROOT}/references/guides/INDEX.md` applies. Create no map, ask no confirmation.

## What is still open?

Before you write any plan or Mission file, read `${CLAUDE_PLUGIN_ROOT}/references/questions.md` now, whole. It says what counts as a question, how to ask it and how each answer enters the Mission file. Look for the questions that this request leaves.

Then, whatever the risk:

- **Nothing is open, or the request is small and clear and every open point has a safe default**: the direct route, without asking.
- **Something else is open, in one known area**, even if the request is vague: ask, then the direct route.
- **The wanted result cannot be told, or more than one area fits**: the full flow, which does the asking.

## Ask before the plan

Send one short message as `${CLAUDE_PLUGIN_ROOT}/references/questions.md` says, with nothing else: no plan, no criteria, no account of what you read. Then wait, and write no Mission file before the answer.

After the answer, take the direct route, however many questions there were, and do not ask a second round. An approval that came with the answer is not the sign-off: no plan existed. Change to the full flow only if the answer leaves the result or the area unknown; `ultramarine:define` then has one round left.

## The direct route

Look at what the change itself makes worse or opens: what can someone do afterwards, combined with what they can do today, and what else reads what changes? The plan closes such a gap when the fix is in the touched code or right beside it.

If the Mission creates or redesigns a screen, before writing the file invoke `ultramarine:ui-ux-handler` once, only to decide, not to build; reuse decisions already in the file instead. The task that builds the screen lists the states, texts and components it must have, because its builder receives only the task. What the skill proposes goes under Assumptions as `Decision:`, and is no reason for the full flow.

Copy `${CLAUDE_PLUGIN_ROOT}/references/mission-template.md` to `docs/ultramarine/missions/<YYYY-MM-DD>-<slug>.md`, keep its keys, headings and marker line, and fill what is above the marker, in the user's language:

- `route: direct` in the frontmatter
- the problem and what stays out
- criteria `C1`, `C2`..., one observable behavior per row, each with the test or command that would fail without it
- under Assumptions, each default with where it comes from, each risk that remains, and the answers and what stayed open, as `questions.md` says
- a plan of a few lines: the approach, with the IDs of the Lessons used; a line `Base: <branch>` with the reason, only if it depends on unmerged work; and the tasks, as `T1 | <files> | depends on: none | tier: light | proves C1` (or `standard`, `strong`)

Then invoke `ultramarine:plan`, which asks for the sign-off.

## The full flow

Invoke `ultramarine:recon`, followed by `ultramarine:define` and `ultramarine:plan`. The next message that waits for the user opens with the open decision; do not announce it here. Do not read or ask again what was read or asked here.

## Changing the route

The user can choose the other route at any time before execution:

- **To the full flow**: set `route: full` and `state: draft`, empty the Plan section, moving any decisions about a screen to Assumptions, and continue as above.
- **To the direct route**: ask first, as above, what is open and was never asked, if the Mission still has a round. Then write the file as above, revising the draft if there is one instead of copying the template. What was not answered enters it as `questions.md` says.
