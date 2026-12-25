---
name: intermission
description: Opening phase of Ultramarine. Use at the start of every new Mission, or when the user wants to switch between the direct route and the full flow, or to map a project. Asks what the request leaves open before any plan, decides whether the Mission goes straight to the plan or first through definition, and writes or refreshes docs/ultramarine/recon.md, the short map later phases read.
---

# Intermission

Ask what the request leaves open before the plan, so that the user does not discover a choice inside it. No code changes here.

## Read

Read the code that the request touches and whoever uses it, `docs/ultramarine/recon.md` if it exists, the rows of `docs/ultramarine/lessons.md` whose trigger matches. On the direct route, create no map and ask no confirmation.

## What is still open?

Before you write any plan or Mission file, read `${CLAUDE_PLUGIN_ROOT}/references/questions.md` now, whole. It says what counts as a question, how to ask it and how each answer enters the Mission file. Whatever the route, show the *Assumptions* of *How to ask* before you act. Look for the questions that this request leaves.

Then, whatever the risk, take the first that fits:

- **The request is only to map the project**: *The map*, sent alone.
- **The wanted result cannot be told** (not even an answer about a value or a rule would settle it), **or more than one area fits**: the full flow, which does the asking.
- **Nothing is open, or the request is small and clear and every open point has a safe default**: the direct route, without asking.
- **Anything else**, vague or not: ask, then the direct route.

## Ask before the plan

Send one short message as `${CLAUDE_PLUGIN_ROOT}/references/questions.md` says, with nothing else but the question about old defects, if `ultramarine:start` has one: no plan, no criteria, no account of what you read. Then wait, and write no Mission file before the answer.

After the answer, take the direct route, however many questions there were, and do not ask a second round. An approval that came with the answer is not the sign-off: no plan existed. Change to the full flow only if the answer leaves the result or the area unknown; `ultramarine:define` then has one round left.

## The direct route

If the Mission creates or redesigns a screen, before writing the file invoke `ultramarine:ui-ux-handler` once, only to decide, not to build; reuse decisions already in the file instead. The task that builds the screen lists the states, texts and components it must have, because its builder receives only the task. What the skill proposes goes under Assumptions as `Decision:`, or `Decision: (new)` if it is a business choice nobody was asked about, and is no reason for the full flow.

Copy `${CLAUDE_PLUGIN_ROOT}/references/mission-template.md` to `docs/ultramarine/missions/<YYYY-MM-DD>-<slug>.md`, keep its keys, headings and marker line, and fill these, in the user's language:

- `route: direct` in the frontmatter
- the problem and what stays out; a small Mission (`ultramarine:plan`, *Size of the file*) leaves them and the approach below empty
- criteria `C1`, `C2`..., one observable behavior per row, each with the test or command that would fail without it
- under Assumptions, each default with where it comes from, each risk that no criterion can close, and the answers and what stayed open, as `questions.md` says
- a plan of a few lines: the approach, with the IDs of the Lessons used; a line `Base: <branch>` with the reason, only if it depends on unmerged work; and the tasks, as `T1 | <files> | depends on: none | tier: light | proves C1` (or `standard`, `strong`)
- **Method**: if the user or the project asks for TDD, BDD or contract first, the tasks follow it; otherwise one test per criterion
- in the Log, the round of questions, if there was one, as `questions.md` says

Then do *Design and security in a Mission*, and invoke `ultramarine:plan`, which asks for the sign-off.

## The full flow

Write or refresh the map as *The map* says, then invoke `ultramarine:define`, which invokes `ultramarine:plan`. The next message that waits for the user opens with the open decision; do not announce it here. Do not read or ask again what was read or asked here.

## Design and security in a Mission

The order, in both routes: answers, then the Mission file written with its assumptions, then this, then `ultramarine:plan`, then the sign-off. Their results land in that file:

- Invoke `ultramarine:system-design` if the Mission creates a new service or module, or changes how parts connect, a new call to a system the project does not control included, and a technical alternative exists. Its result enters the Mission as a `Technical decision:` line, in the form of the template. A Mission with no technical alternative does not invoke it. Adding or changing a field of an existing module is not a new module.
- Invoke `ultramarine:security-guard` if the Mission touches authentication, money, personal data or a migration, on the files and modules the Mission will change. What it finds becomes criteria or assumptions in the Mission file before the plan.

Neither asks again what *How to ask* already settled. In the full flow, `ultramarine:define` writes the file and does this just before it invokes `ultramarine:plan`.

## The map

Learn the terrain from the code, and ask only what the code cannot answer, such as which environment is production. Write in the user's language except for the headings.

**No map yet**: read manifests, workspace files, CI, entry points and the README, then write `docs/ultramarine/recon.md`:

```markdown
# Recon
Confirmed by:

## Structure
## Commands
## Main routines
## Existing documentation
## Risks
## Models by role
light: haiku, standard: sonnet, strong: opus
```

- **Structure**: monorepo, workspace or single package, and what each main folder does.
- **Commands**: build, test, lint and run, exactly as the project defines them. Mark the ones you did not run as not verified.
- **Main routines**: what the system does and the file where each routine starts.
- **Existing documentation**: paths, with a warning where a document contradicts the code.
- **Risks**: money, authentication, personal data, code without tests, fragile integrations.
- **Models by role**: `light` for well-specified tasks, `standard` for those that need judgment, `strong` for a costly mistake; the general reviewer runs on sonnet. The user may change them.

Keep it under 600 words: point to files, leave out what a quick search would find.

**Map exists**: refresh only the area this Mission touches, correcting the wrong lines and marking each `(unconfirmed)`. Leave the rest as it is, even unchecked: mapping everything again is the cost this file avoids. If the code it describes changed since the map was written, treat those lines as wrong. If `Confirmed by:` is empty, ask for confirmation once more; if filled and nothing changed, say so and move on.

**Database**: connect only after the user authorizes that specific connection, and then only read: `SELECT` and metadata. An environment nobody identified counts as production. Keep credentials and personal data out of the map.

**Confirmation**: in a Mission, the message that waits for the user opens with one line, the level and the open decision; if the level is not the one announced, say that it changed and why. `ultramarine:define` sends the new map, or the corrected lines, with its questions and asks for the name of who confirms; add at most 2 questions about the terrain, only if the answer would change the map, asked as *How to ask* says. In a Mission, do not wait for the map: `ultramarine:define` sends it with its questions, unless the answer about the terrain would change those questions, and then send the map alone and wait. Outside a Mission, send it alone. Sent alone, it is not a round of questions. When the answer brings a name, fill `Confirmed by: <name>, <YYYY-MM-DD>` and remove the `(unconfirmed)` marks. If it brings none, even with a "yes" to everything, do not ask again: leave both as they are, say so, and continue. A name found in git or in the system is not a confirmation.

## Changing the route

The user can choose the other route at any time before execution:

- **To the full flow**: set `route: full`, run `node "${CLAUDE_PLUGIN_ROOT}/scripts/mission.mjs" state "<file>" draft`, empty the Plan section, moving any decisions about a screen to Assumptions, and continue as above.
- **To the direct route**: ask first, as above, what is open and was never asked, if the Mission still has a round. Then write the file as above, revising the draft if there is one instead of copying the template. What was not answered enters it as `questions.md` says.
