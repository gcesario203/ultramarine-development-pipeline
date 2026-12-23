---
name: intermission
description: Triage phase of Ultramarine. Use at the start of every new Mission, before reconnaissance, or when the user wants to switch between the direct route and the full flow. Decides whether the request is clear enough to need a single sign-off.
---

# Intermission

Find out whether the request still hides a decision. If it does not, one sign-off is enough. No code changes here.

## Read

Read the code that the request touches and whoever uses it, `docs/ultramarine/recon.md` if it exists, the rows of `docs/ultramarine/lessons.md` whose trigger matches, and only the Guides whose trigger in `${CLAUDE_PLUGIN_ROOT}/references/guides/INDEX.md` applies. Create no map and ask for no confirmation.

## Is it clear?

It is if all four hold, each checked against the request and the code:

1. The request says the expected result, so you can write the criteria without inventing a rule.
2. The request says, or the code shows, what must not change. If it creates or alters something seen or used from outside and does not say whether anything about it was already promised, published, sent or agreed, it is clear only if no such promise could change the result: the request already settles the point, or what outsiders use stays the same.
3. You know where the change goes, and it is one area.
4. No decision is left for a person to make.

A choice that nobody stated is a decision if the signer could fairly say later that the result is not what they approved, however sensible your answer looks. Otherwise it is an assumption: the request, the code or the project's documents point to the answer, it is a detail done as the project already does, or it is technical and neither the users of the system nor those who answer for it would notice. Size and risk do not make a request unclear, and neither does a gap that the change opens and the plan can close, as below.

## Clear: the direct route

Look at what the change itself makes worse or opens: what can someone do afterwards, combined with what they can do today, and what else reads what changes? The plan closes such a gap when the fix is in the touched code or right beside it.

If the Mission creates or redesigns a screen, invoke `ultramarine:ui-ux-handler` once, before writing the file, only to decide, building nothing; reuse decisions already in the file instead. The task that builds the screen lists the states, texts and components it must have, because whoever builds it receives only the task. What the skill proposes goes under Assumptions as `Decision:`, and does not make the request unclear.

Copy `${CLAUDE_PLUGIN_ROOT}/references/mission-template.md` to `docs/ultramarine/missions/<YYYY-MM-DD>-<slug>.md`, keep its keys, headings and marker line, and fill what is above the marker, in the user's language:

- `route: direct` in the frontmatter
- the problem and what stays out
- criteria `C1`, `C2`..., one observable behavior per row, each with the test or command that would fail without it
- under Assumptions, each default with where it comes from, and each risk that remains
- a plan of a few lines: the approach, with the IDs of the Lessons used; a line `Base: <branch>` with the reason, only if it depends on work not merged yet; and the tasks, as `T1 | <files> | depends on: none | tier: light | proves C1` (or `standard`, `strong`)

Then invoke `ultramarine:plan`, which finds the plan written and asks for the sign-off.

## Not clear: the full flow

Invoke `ultramarine:recon`, followed by `ultramarine:define` and `ultramarine:plan`. The next message that waits for the user opens with the open decision; do not announce it here. Do not read again what you read here.

## Changing the route

The user can choose the other route at any time before execution:

- **To the full flow**: set `route: full` and `state: draft`, empty the Plan section, moving any decisions about a screen to Assumptions, and continue as above.
- **To the direct route**: write the file as above, revising the draft if there is one instead of copying the template. Each decision still open goes under Assumptions as `Decision:`, with the answer you recommend, and the user takes it by signing. A fact that only the user knows is never a `Decision:`: list it as unanswered, with what is assumed and what changes if that is wrong, and the message that asks for the sign-off says it is open.
