---
name: execute
description: Execution phase of Ultramarine. Use when the user asks to execute, implement or continue a planned Mission. Does the approved tasks on an own branch, has them reviewed once and records the evidence.
---

# Execute

Carry out the approved plan and answer each criterion with evidence. The sign-off covers the plan, so work to the end and stop only where this skill says. It never covers merge, deploy, publishing, migration of a shared database or data deletion, and covers push or PR only if `authorizes` says so. Speak the user's language; in Portuguese, the sign-off is the Visto.

## Sign-off and branch

Find the Mission; the first command prints the open ones as state, branch, path and title. If more than one fits, ask. If it has a branch, switch to it, because the file there is the current one; if uncommitted changes block the switch, stop and say which. Then run the gate, also when resuming:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/mission.mjs" list
node "${CLAUDE_PLUGIN_ROOT}/scripts/mission.mjs" gate "<file>"
```

Continue only if the gate exits with 0; after an edit to the plan the frontmatter still shows the old approval. If the gate fails or cannot run, change no code, say which sign-off is missing or stale, and point to `ultramarine:plan`; if the state is `stopped`, give the choices under "When to stop". Never repair the approval yourself.

If the Mission has no branch yet (`working tree`), in this order and before any code:

1. Look for uncommitted changes in the files of the tasks. They are the user's: stop and say which.
2. Create the branch from its base: the one in the `Base:` line of the plan or, without that line, the project's default branch, never whichever branch is checked out. The name ends with the slug (the file name without the date), after the prefix this project uses. If you cannot, stop and say so.
3. Set `state: executing` and commit the Mission file alone, so that a later session finds the branch.

If it already has one, uncommitted changes in the files of an unfinished task are interrupted work: check them and build on them. If the state is `approved`, the plan was signed again: empty the old Result table and set `state: executing`.

Any other uncommitted change outside `docs/ultramarine` is the user's: leave it alone, or stop and say which if it is in the way.

A task is done when it is committed; do not redo it. Failures, new routes, reviews and correction rounds count only if they come after the last `sign-off:` line. If all tasks are done, run only the reviews still missing after that line; with none missing and no blocker left, go to the Result.

In the Mission file, edit only `state`, `models` and what is below the marker.

## Tasks

In `individual` mode, do the tasks yourself, following the dependencies. In `chapter` mode, dispatch `ultramarine:marine`, up to 3 at once, each with a task whose dependencies are committed and whose files no other marine has. Give each its task, criteria, files and check command. Pass the model of the tier: `light` haiku, `standard` sonnet, `strong` opus, unless `docs/ultramarine/recon.md` says otherwise. What a marine needs elsewhere is yours to do, if the plan covers it.

For each task:

1. Run its check yourself and read the diff. Undo only what a marine edited outside its files.
2. Add a line at the end of the Log; its order is how later sessions tell what came after the sign-off.
3. Commit only the files of that task and the Mission file, with the task ID in the message.

Write in `models` which model did the work.

A failure is a check that does not pass once the task was considered ready, including the ones a marine reports. Log each. A check that cannot run here is not a failure: log it and go on. After two in a row on the same task, find the cause, log it, and take one new route inside the approved scope.

## Review once

With all tasks committed, dispatch one `ultramarine:reviewer`. Add `ultramarine:security-reviewer` only if the change touches authentication, personal data, upload, an exposed endpoint, or money charged, paid, refunded, held or owed; a report that only reads amounts does not count. Give them only:

- the command that shows the diff from that same base: `git diff <base>...HEAD -- . ":!docs/ultramarine"`
- the criteria, copied
- the accepted decisions, copied: approach and assumptions

Leave out how the work went. Log the verdict and the notes, which cause no work. Fix any blockers in one round, run the checks and commit. Then send the reviewer that raised each one only that blocker and the diff of the fix. There is no second round. If the review cannot run, log that and tell the user.

## Result

Fill the Result table, one row per criterion, from the final code:

- **Status**: `resolved`, `partial` or `failed`; in Portuguese, `resolvido`, `parcial` or `falhou`.
- **Evidence**: a command and what it printed, or something observed in this session.

What could not run here, or needs a person, is `partial`: say what is missing and how to check it. A remaining blocker means not `resolved`.

Commit the Mission file and, unless you must stop, invoke `ultramarine:finish`.

## When to stop

- The new route failed too.
- A criterion or the scope must change, even if nothing has failed yet.
- A blocker remains after the correction round. Fill the Result first.

Set `state: stopped`, log the reason or the blocker, and commit the Mission file without failing code. Tell the user what each attempt showed, the cause and the options. The way on is `ultramarine:plan` and a new sign-off, which allows new attempts and a new review.

A person who gives their name can also accept a remaining blocker as it is: log who accepted what, mark the affected criterion `partial`, commit, and invoke `ultramarine:finish`.
