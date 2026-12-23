---
name: intermission
description: Triage phase of Ultramarine. Use at the start of every new Mission, before reconnaissance, or when the user wants to switch between the direct route and the full flow. Asks what the request leaves open before any plan, and decides whether one sign-off is enough.
---

# Intermission

Find what the request leaves open and ask it before the plan, so that the user does not discover a choice inside it. No code changes here.

## Read

Read the code that the request touches and whoever uses it, `docs/ultramarine/recon.md` if it exists, the rows of `docs/ultramarine/lessons.md` whose trigger matches, and only the Guides whose trigger in `${CLAUDE_PLUGIN_ROOT}/references/guides/INDEX.md` applies. Create no map and ask for no confirmation.

## What is still open?

Before you write any plan or Mission file, look for what neither the request, nor the code, nor the project's documents settle:

- **Rules and limits** that nobody stated.
- **Facts that only the user has**: the expected use, who else reads or writes the data, what was already promised, published, sent or agreed outside the repository.
- **Who else the change touches**, and what they should see.

These are places to look, not a list to recite. Keep only what would change the result.

A choice that nobody stated is a decision if the signer could fairly say later that the result is not what they approved, however sensible your answer looks. A long, detailed request can hide one too. Otherwise it is an assumption: the request, the code or the documents point to the answer, it is a detail done as the project already does, or it is technical and neither the users of the system nor those who answer for it would notice. Nor is it a question when the change opens a gap that the plan can close, as below.

Then take one way. Size and risk do not count:

- **Nothing is open**: the direct route, without asking anything.
- **Something is open, but the request says the result it wants and you know the one area where it goes**: ask, then the direct route.
- **The request is vague, or more than one result or area would fit it**: the full flow, which does the asking.

## Ask before the plan

Send one short message with only the questions, and wait. No Mission file exists yet. Leave out the plan, the criteria and what you read.

Number the questions, at most 5: those that change the result most. The rest go in the list below them. Each says in a few words why it matters and what you will do without an answer:

- **Decision**: give the options and recommend one. Say that "yes" accepts the recommendations.
- **Fact that only the user has**: ask it openly, with no value recommended. Say that "yes" does not answer it and "I do not know" does.

Below them, list in short lines what you will assume and the user could contradict. Say that they may also answer "follow your defaults".

After the answer, take the direct route, however many questions there were. Do not ask a second round. A fact still without an answer, even after a "yes" or "follow your defaults", goes under Assumptions as unanswered, with what is assumed and what changes if it is wrong, and the request for the sign-off says that it is open. Change to the full flow only if the answer shows that the request was vague.

## The direct route

Look at what the change itself makes worse or opens: what can someone do afterwards, combined with what they can do today, and what else reads what changes? The plan closes such a gap when the fix is in the touched code or right beside it.

If the Mission creates or redesigns a screen, invoke `ultramarine:ui-ux-handler` once, before writing the file, only to decide, building nothing; reuse decisions already in the file instead. The task that builds the screen lists the states, texts and components it must have, because whoever builds it receives only the task. What the skill proposes goes under Assumptions as `Decision:`, and is no reason for the full flow.

Copy `${CLAUDE_PLUGIN_ROOT}/references/mission-template.md` to `docs/ultramarine/missions/<YYYY-MM-DD>-<slug>.md`, keep its keys, headings and marker line, and fill what is above the marker, in the user's language:

- `route: direct` in the frontmatter
- the problem and what stays out
- criteria `C1`, `C2`..., one observable behavior per row, each with the test or command that would fail without it
- under Assumptions, each default with where it comes from, and each risk that remains. A business choice nobody was asked about enters only if discovered while planning, as `Decision: (new)`
- a plan of a few lines: the approach, with the IDs of the Lessons used; a line `Base: <branch>` with the reason, only if it depends on unmerged work; and the tasks, as `T1 | <files> | depends on: none | tier: light | proves C1` (or `standard`, `strong`)

Then invoke `ultramarine:plan`, which asks for the sign-off.

## The full flow

Invoke `ultramarine:recon`, followed by `ultramarine:define` and `ultramarine:plan`. The next message that waits for the user opens with the open decision; do not announce it here. Do not read again what you read here, nor ask again what was asked here.

## Changing the route

The user can choose the other route at any time before execution:

- **To the full flow**: set `route: full` and `state: draft`, empty the Plan section, moving any decisions about a screen to Assumptions, and continue as above.
- **To the direct route**: ask first, as above, what is open and was never asked. Then write the file, revising the draft if there is one instead of copying the template. A decision that was asked and not answered goes under Assumptions as `Decision:`, with the answer you recommend, and the user takes it by signing. A fact is never a `Decision:`: it is unanswered, as above.
