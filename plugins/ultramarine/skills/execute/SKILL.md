---
name: execute
description: Execution phase of Ultramarine. Use when the user asks to execute, implement or continue a planned Mission. Checks the human sign-off, does the tasks on an own branch, has them reviewed once and records evidence for each criterion.
---

# Execute

Carry out the approved plan and answer each criterion with evidence. The sign-off already gave permission, so work to the end and come back to the user only where this skill says so. Speak their language; in Portuguese, the sign-off is the Visto.

## Check the sign-off

Find the Mission file in `docs/ultramarine/missions/`; if more than one fits, ask. Before anything else, also when resuming, run:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/mission.mjs" gate "<file>"
```

Continue only if it exits with 0. The frontmatter alone proves nothing: after an edit to the plan it still shows the old approval. If the gate fails or cannot run, change nothing, tell the user which sign-off is missing or stale, and point to `ultramarine:plan`. Never repair the approval yourself: it is a person's answer.

## Branch

Before any code, create a branch for this Mission, or stay on the current one if it was made for it. If you cannot, stop and say so: the sign-off does not cover the default branch.

Uncommitted changes that were already there belong to the user: keep them out of your commits, and if they are in the way, stop and say which.

If the Log has entries, the Mission was started before. The Log and `git log` show which tasks are done; do not redo them. Uncommitted changes in the files of an unfinished task are probably the interrupted work: check them and build on them. With `state: executing`, the failures, the review and the correction round in the Log also count as spent. With `state: approved`, a person has signed again after them, so those counts start over.

Then set `state: executing`. In the Mission file, edit only `state`, `models` and what is below the marker; the rest is what was approved.

## Tasks

In `individual` mode, do the tasks yourself, following the dependencies. In `chapter` mode, dispatch `ultramarine:marine`, up to 3 at the same time, each with a task whose dependencies are committed and whose files no other running marine has. Give each the task, its criteria, the files it may edit and the command that checks it. Pass the model of the tier: `light` haiku, `standard` sonnet, `strong` opus, unless `docs/ultramarine/recon.md` says otherwise. What a marine reports as needed outside its files is yours to do, if the plan covers it.

For each task, in either mode:

1. Run its check yourself and read the diff. If a marine edited something outside its files, undo that edit and nothing else.
2. Commit only the files of that task, with its ID in the message.
3. Add a line to the Log.

Write in `models` which model did the work.

## When a task fails

A failure is a check that does not pass once the task was considered ready, including the ones a marine reports. Log each as it happens, so that a later session counts it too. A check that cannot run in this environment is not a failure: say so in the Log and go on.

After two in a row on the same task, stop trying variations. Find the cause, log it, and take one new route inside the approved scope. If that fails too, or the only way out is to change a criterion or the scope, set `state: stopped`, commit the Mission file without the failing code, leave the remaining tasks, and tell the user what each attempt was and showed, the cause, and the options you see. Going on is their decision, made through `ultramarine:plan`.

## Review once

With all tasks committed, dispatch one `ultramarine:reviewer`. Add `ultramarine:security-reviewer` only if the change touches authentication, personal data, upload, an exposed endpoint, or money being charged, paid or owed; a report that only adds up amounts does not count. Give them only:

- the command that shows the diff: `git diff <base>...HEAD -- . ":!docs/ultramarine"`
- the criteria, copied
- the accepted decisions, copied: the approach and the assumptions

Leave out how the work went and what you think of it: a reviewer who knows your reasoning tends to repeat its mistakes.

Log the verdict and the notes; notes cause no work. If there are blockers, fix them in one round, run the checks, commit, and send each blocker with the diff of the fix to the reviewer that raised it, to check only that. There is no second round: a blocker that remains, or that only a change of scope would solve, goes to the user. If the review cannot run, say that the work was not reviewed.

## Result

Fill the Result table with one row per criterion, from the final code:

- **Status**: `resolved`, `partial` or `failed`; in Portuguese, `resolvido`, `parcial` or `falhou`.
- **Evidence**: a command and what it printed, or something you observed in this session.

What could not run here, or only a person can confirm, is `partial`: write what is missing and how to check it. A criterion with a remaining blocker is not `resolved`.

Commit the Mission file. If a blocker remains, wait for the user's decision. Otherwise invoke `ultramarine:finish`, which delivers, any push included.
