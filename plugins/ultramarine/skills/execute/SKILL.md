---
name: execute
description: Execution phase of Ultramarine. Use when the user asks to execute, implement or continue a planned Mission. Checks the sign-off, does the tasks on an own branch, has them reviewed once and records the evidence.
---

# Execute

Carry out the approved plan and answer each criterion with evidence. The sign-off permits what the plan covers, so work to the end and stop only where this skill says. It never covers merge, deploy, publishing, migration of a shared database or data deletion, and covers push or PR only if `authorizes` says so. Speak the user's language; in Portuguese, the sign-off is the Visto.

## Sign-off and branch

Find the Mission file in `docs/ultramarine/missions/`; if more than one fits, ask. First, also when resuming, run:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/mission.mjs" gate "<file>"
```

Then look for a branch that has this Mission file and whose name contains its slug (the file name without the date). If there is one, switch to it and run the gate again, because the file there is the current one. If uncommitted changes block the switch, stop and say which.

Continue only if the gate exits with 0; the frontmatter keeps the old approval after an edit to the plan. If the gate fails or cannot run, change no code, say which sign-off is missing or stale, and point to `ultramarine:plan`; if the state is `stopped`, give the choices under "When to stop". Never repair the approval yourself.

If the Mission has no branch yet, create it before any code, with the slug in the name and the prefix this project uses. If you cannot, stop and say so.

Uncommitted changes outside `docs/ultramarine` belong to the user: leave them alone and uncommitted, and if they are in a file of the tasks or in the way, stop and say which. The exception, only if the Mission already had its branch or the Log shows work after the last `sign-off:` line: changes in the files of an unfinished task are interrupted work, to check and build on.

Do not redo the tasks that the Log and `git log` show as done. Failures, new routes, reviews and correction rounds count only if they come after the last `sign-off:` line. If all tasks are done and a review after that line left no blocker, go to the Result.

If the state is `approved`, empty the Result table, which is older than the sign-off, and set `state: executing`. In the Mission file, edit only `state`, `models` and what is below the marker.

## Tasks

In `individual` mode, do the tasks yourself, following the dependencies. In `chapter` mode, dispatch `ultramarine:marine`, up to 3 at once, each with a task whose dependencies are committed and whose files no other marine has. Give each the task, its criteria, its files and the command that checks it. Pass the model of the tier: `light` haiku, `standard` sonnet, `strong` opus, unless `docs/ultramarine/recon.md` says otherwise. What a marine reports as needed elsewhere is yours to do, if the plan covers it.

For each task:

1. Run its check yourself and read the diff. Undo only what a marine edited outside its files.
2. Commit only the files of that task, with its ID in the message.
3. Add a line to the Log.

Write in `models` which model did the work.

A failure is a check that does not pass once the task was considered ready, including the ones a marine reports. Log each as it happens. A check that cannot run in this environment is not a failure: log it and go on. After two in a row on the same task, find the cause, log it, and take one new route inside the approved scope.

## Review once

With all tasks committed, dispatch one `ultramarine:reviewer`. Add `ultramarine:security-reviewer` only if the change touches authentication, personal data, upload, an exposed endpoint, or money charged, paid, refunded, held or owed; a report that only reads amounts does not count. Give them only:

- the command that shows the diff: `git diff <base>...HEAD -- . ":!docs/ultramarine"`
- the criteria, copied
- the accepted decisions, copied: the approach and the assumptions

Leave out how the work went and what you think of it.

Log the verdict and the notes, which cause no work. If there are blockers, fix them in one round, run the checks and commit. Then send the reviewer that raised each one only that blocker and the diff of the fix. There is no second round. If the review cannot run, log that and tell the user.

## Result

Fill the Result table, one row per criterion, from the final code:

- **Status**: `resolved`, `partial` or `failed`; in Portuguese, `resolvido`, `parcial` or `falhou`.
- **Evidence**: a command and what it printed, or something observed in this session.

What could not run here, or needs a person, is `partial`: say what is missing and how to check it. A criterion with a remaining blocker is not `resolved`.

Commit the Mission file and, unless you must stop, invoke `ultramarine:finish`.

## When to stop

- The new route failed too.
- A criterion or the scope must change, even if nothing has failed yet.
- A blocker remains after the correction round. Fill the Result first.

Set `state: stopped`, log the reason or the blocker, and commit the Mission file without failing code. Tell the user what each attempt showed, the cause and the options. They decide the way on: `ultramarine:plan` and a new sign-off, which allows new attempts and a new review.

A remaining blocker can also be accepted as it is, by a person who gives their name: log who accepted what, mark the affected criterion `partial`, commit, and invoke `ultramarine:finish`.
