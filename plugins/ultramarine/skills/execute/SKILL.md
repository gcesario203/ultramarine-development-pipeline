---
name: execute
description: Execution phase of Ultramarine. Use when the user asks to execute, implement or continue a planned Mission. Does the approved tasks, has them reviewed and records the evidence.
---

# Execute

Carry out the approved plan and answer each criterion with evidence. Work to the end and stop only where this skill says. The sign-off never covers merge, deploy, publishing, migration of a shared database or data deletion, and covers push or PR only if `authorizes` says so. Speak the user's language; in Portuguese, the sign-off is the Visto.

## Sign-off and branch

Find the Mission; if more than one fits, ask. If it has a branch, switch to it; if uncommitted changes block the switch, stop and say which. Then run the gate, also when resuming:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/mission.mjs" list
node "${CLAUDE_PLUGIN_ROOT}/scripts/mission.mjs" gate "<file>"
```

If the gate, run from the root, fails or cannot run, change no code, say which sign-off is missing or stale, and point to `ultramarine:plan`; if the state is `stopped`, give the choices under "When to stop". If only the state fails and the user asks for what a signed criterion already promises, go to *Correction the user asks for*. A sign-off older than the plan, by the Log or this conversation, is missing too. Never repair the approval yourself.

If the Mission has no branch yet (`working tree`, or a branch whose name does not end with the slug), in this order, before any code:

1. Look for uncommitted changes in the files of the tasks. They are the user's: stop and say which.
2. Create the branch from its base: the one in the `Base:` line of the plan or, without it, the default branch. The name ends with the slug (the file name without the date), after this project's prefix. If you cannot, stop and say so.
3. Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/mission.mjs" state "<file>" executing` and commit the Mission file alone.

If it already has one, uncommitted changes in the files of an unfinished task are interrupted work: check and build on them. If the state is `approved`, the plan was signed again: empty the old Result table and run `node "${CLAUDE_PLUGIN_ROOT}/scripts/mission.mjs" state "<file>" executing`.

Any other uncommitted change outside `docs/ultramarine` is the user's: leave it or, if in the way, stop and say which.

A task is done when it is committed; do not redo it. Failures, new routes, reviews and correction rounds count only if they come after the last `sign-off:` or `correction asked:` line. After a `correction asked:` line, the work is that correction: it is done when its fix and the review of that fix are logged. If all are done, run only the reviews still missing after that line; with none missing and no blocker left, go to the Result.

Write every Log entry with this command in the Bash tool, never by editing. Keep `EOF` quoted.

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/mission.mjs" log "<file>" <<'EOF'
<what happened>
EOF
```

## Tasks

In `individual` mode, do the tasks yourself. In `chapter` mode, dispatch `ultramarine:marine`, up to 3 at once, each with a task whose dependencies are committed and whose files no other marine has. Give each its task, criteria, files and check command. Pass the model of the tier: `light` haiku, `standard` sonnet, `strong` opus, unless `docs/ultramarine/recon.md` says otherwise. If there is no map, take the commands from the criteria and the project's files, and create none.

With `route: direct`, before the code of each task, name the choices that the Mission file leaves open. If the person who signed could fairly say that the result is not what they approved, the choice is theirs: stop as below and ask it as *How to ask* in `${CLAUDE_PLUGIN_ROOT}/references/questions.md` says. Otherwise do as the project already does, log what you chose and go on.

For each task:

1. Run its check yourself and read the diff. Undo only what a marine edited outside its files.
2. Log it, with what the check printed.
3. Commit only the files of that task and the Mission file, with the task ID in the message.

Write in `models` which model did the work.

Log each failure: a check that does not pass once the task was considered ready, including those a marine reports. A check that cannot run here is not a failure: log it and go on. After two in a row on the same task, find the cause, log it, and take one new route inside the approved scope.

## Review once

With all tasks committed, dispatch one `ultramarine:reviewer`. Add `ultramarine:security-reviewer` only if the change touches the risk floor (authentication, money, personal data or a migration), an upload or an exposed endpoint; money counts when the change affects how it is calculated, charged, moved or stored, not when it only displays amounts. Pass the security reviewer the `strong` model; the reviewer keeps its own. Give them only:

- the command that shows the diff from the same base: `git diff <base>...HEAD -- ":/" ":(top,exclude)docs/ultramarine"`
- the criteria, copied
- for a criterion of size, time or rate, the number the user gave, or that nobody gave one
- the accepted decisions, copied: approach and assumptions

A criterion with no test, unless its row names an observation, or with a finding against it, is a BLOCKER that stops the delivery like any other blocker. Leave out how the work went. Log the verdict and the notes, which cause no work. Fix any blockers in one round, each in every form its input can take, by the simplest rule that covers them all, not only the examples given; run the checks and commit. Then send the reviewer that raised each one only that blocker and the diff of the fix, asking whether it is solved and, if not, which input still breaks it, whether ordinary use brings that input, what harm it does, and who gets data, money or access that is not theirs, a reader of a log included.

There is no second round of your own: what is not solved remains a blocker. One exception: when that reviewer says that only an input someone would have to build on purpose still breaks it, and that nobody gets data, money or access that is not theirs, it is no blocker: log that answer, mark the criterion `partial`, with the input and the harm in its evidence, and go on. If the review cannot run, log that and tell the user.

## Result

Fill the Result table, one row per criterion, from the final code:

- **Status**: `resolved`, `partial` or `failed`; in Portuguese, `resolvido`, `parcial` or `falhou`.
- **Evidence**: a command and what it printed, or something you observed.
- **A criterion of size, time or rate**: its evidence is a test or script in the repository, run at the criterion's size, and what it printed. A measurement by a file outside the repository may be reported, but leaves the criterion `partial`. A tighter margin of your own, or a number nobody gave, fails no test, leaves no criterion `partial` and stops nothing: report what was measured beside it.

What could not run here, or needs a person, is `partial`: say what is missing and how to check it. A remaining blocker means not `resolved`.

Commit the Mission file and, unless you must stop, invoke `ultramarine:finish`.

## When to stop

- The new route failed too.
- A criterion or the scope must change, even if nothing has failed.
- A blocker remains after the correction round. Fill the Result first.

Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/mission.mjs" state "<file>" stopped`, log the reason or blocker, and commit the Mission file without failing code. Tell the user what each attempt showed, the cause and the ways on: *Correction the user asks for*; `ultramarine:plan` and a new sign-off; or, for a blocker, a person who gives their name accepts it.

When someone accepts a blocker: log who accepted what, mark the affected criterion `partial`, commit, and invoke `ultramarine:finish`.

## Correction the user asks for

When, after a stop or the delivery, the user asks for what a signed criterion already promises, a remaining blocker included, it needs no new sign-off. Leave everything above the marker as it is and run:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/mission.mjs" correction "<file>" <<'EOF'
<who asked, and for what>
EOF
```

Then do one round, as in *Review once*: send the fix to the reviewer that raised it or, if none did, to `ultramarine:reviewer`, and to `ultramarine:security-reviewer` when the fix touches what calls for it. Log the verdict, update the Result and invoke `ultramarine:finish`.

If the same answer asks for something else too, do the correction first. A new ability, another criterion or scope, a fix that costs something the user asked for, or a file this command refuses goes to `ultramarine:plan` or, if the Mission is `done`, to a new one by `ultramarine:start`. For what was already told as *What cannot be done here*, say it again in one line and ask nothing.
