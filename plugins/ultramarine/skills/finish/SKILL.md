---
name: finish
description: Finalization phase of Ultramarine. Use when the tasks of a Mission are done and reviewed and it must be closed, delivered or pushed, or when someone brings the result of a check it left pending. Sets the honest final state, records Lessons and delivers what was authorized.
---

# Finish

Say plainly what was solved and what was not, and deliver only what a person authorized. Speak the user's language; in Portuguese, the sign-off is the Visto.

## Check that it can be closed

The first command prints the state, branch, path and title of each Mission. Work on the branch of this one, then run the gate:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/mission.mjs" list --all
node "${CLAUDE_PLUGIN_ROOT}/scripts/mission.mjs" gate "<file>"
```

If the plan changed after the approval, the sign-off no longer covers the work: close and deliver nothing, and invoke `ultramarine:plan`. Only a Mission that is not `executing` may fail the gate, and only because of its state. Then read the Log after its last `sign-off:` line:

- **`executing`**: go on if all tasks are done, the reviews are logged and no blocker is open. Otherwise invoke `ultramarine:execute`. A review logged as impossible to run does not hold the Mission, but goes in the report.
- **`stopped`**: go on only if the Log says that a named person accepted the remaining blocker. Otherwise deliver nothing. Say why it stopped and the way on: `ultramarine:plan` and a new sign-off or, if a blocker remained after the review, a person who gives their name accepts it as it is, which `ultramarine:execute` records.
- **`partial`, and the user brings the result of a pending check**: write in that row who saw what and when; ask if they did not say. The scope is the same, so no new sign-off is needed. If the check passed, close again. If it failed, mark the criterion `failed`, commit and invoke `ultramarine:plan`.
- **`done` or `partial`** otherwise: go to Deliver and do only what is missing.
- **`draft` or `approved`**: nothing to close yet. The next step is `ultramarine:plan` or `ultramarine:execute`.

## Close

Run the same script with `close "<file>"`. It prints each criterion without a valid status or without evidence. Do now what its "How it will be proven" says and write what you saw. If that cannot be done here, the criterion is `partial` (in Portuguese, `parcial`): say what is missing and who can check it. Evidence is something observed, not what the code should do.

When it exits with 0, set `state`:

- `done`: every criterion is resolved.
- `partial`: some criterion is partial or failed, and either a person accepted that or nothing more can be done within the approved scope. If more could be done, ask first: accept it as it is, or go back to `ultramarine:plan`?

## Lessons

A Lesson would have changed what was done in this Mission and can apply again in another. Look in the Log for failures and their causes, blockers and wrong assumptions. Zero is a good answer, and usual for a small Mission; the limit is 3.

They live in `docs/ultramarine/lessons.md`:

```
| ID | trigger | action | evidence | date | seen |
|---|---|---|---|---|---|
| L1 | <situation in which it applies> | <what to do> | <Mission and what happened in it> | <YYYY-MM-DD> | 1 |
```

If the trigger is already there, add this Mission to the evidence and 1 to `seen`, without a new row; if this Mission is already in the evidence, change nothing. Then run the script with `lessons "docs/ultramarine/lessons.md"`:

- **`proposal: L<n>`**: it happened at least twice, so propose a project skill in `.claude/skills/<name>/`, or a change to the one the row already names: when it applies and what it says, worded so that it would have helped every time. Ask for the name of who approves, and write it only with that. Note the outcome in the action cell, such as `(skill refused at seen 2)` or `(skill: <name>)`, and propose again only if `seen` grew since. The answer comes after the delivery, so commit the note and the skill on the Mission branch then.
- **More than 30**: merge rows that say the same or retire the ones that no longer apply, and tell the user which.

If a Lesson would help any project, show the user a text for an Ultramarine Guide, without names, data or code of this client. Do not write in the plugin's folder.

## Deliver

1. Commit the Mission file, the Lessons and what this Mission changed in `docs/ultramarine/`, such as the map, on the Mission branch. If it was merged and deleted, create one from the default branch.
2. If there is no remote, say that the branch is only local. The delivery ends there.
3. Push the Mission branch, and open the PR with the criteria and their results, only if `authorizes` in the frontmatter includes each one. First look at what the push publishes: `git log <remote>/<base>..HEAD`, where the base is the `Base:` of the plan or the default branch (use the local one if the remote does not have it). If there are commits that are not of this Mission, push nothing: say which, and ask. Name the remote and the branch in the command. If something fails, report it; never force.

Merge, deploy, publishing, migration of a shared database and data deletion are never covered by the sign-off, even if `authorizes` mentions them. If the user wants one, ask a single question that names the action and the target, and wait.

## Report

Start with what is not solved, not delivered or needs a person; for each pending check, say how to do it and ask the user to come back with the result. Then the result of each criterion in one line, where the code is (branch, push, PR), the Lessons and any skill proposal.
