---
name: finish
description: Finalization phase of Ultramarine. Use when the tasks of a Mission are done and reviewed and it must be closed, delivered or pushed, or someone brings the result of a check it left pending.
---

# Finish

Deliver only what a person authorized, and say plainly what was not solved. Speak the user's language; in Portuguese, the sign-off is the Visto.

## Check that it can be closed

Work on the branch of this Mission, which the first command prints, then run the gate:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/mission.mjs" list --all
node "${CLAUDE_PLUGIN_ROOT}/scripts/mission.mjs" gate "<file>"
```

If the plan changed after the approval, the sign-off no longer covers the work: close and deliver nothing, and invoke `ultramarine:plan`. Only a Mission that is not `executing` may fail the gate, and only because of its state. Then read the Log after its last `sign-off:` or `correction asked:` line:

- **`executing`**: go on if all tasks are done, the reviews are logged, the correction asked for, if any, included, and no blocker is open. Otherwise invoke `ultramarine:execute`. A review logged as impossible to run does not hold the Mission, but goes in the report.
- **`stopped`**: go on only if the Log says that a named person accepted the remaining blocker. Otherwise deliver nothing. Say why it stopped and the ways on of *When to stop* in `ultramarine:execute`.
- **`partial`, and the user brings the result of a pending check**: write in that row who saw what and when (ask if they did not say), and log it as below. No new sign-off is needed. If the check passed, close again. If it failed, mark the criterion `failed`, commit and ask whether to correct it: `ultramarine:execute`, *Correction the user asks for*.
- **The user asks for what a signed criterion already promises**: invoke `ultramarine:execute`, *Correction the user asks for*.
- **`done` or `partial`** otherwise: if the final file is not committed yet, do the README and the Lessons first. Then deliver, only what is missing.
- **`approved`**: the work is not done. Invoke `ultramarine:execute`.

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/mission.mjs" log "<file>" <<'EOF'
<who saw what, and when>
EOF
```

## Close

**Branching and versions**: the Mission's branch and PR are settled; a new branching or versioning strategy is a Mission of its own.

Run the same script with `close "<file>"`. It prints each criterion without a valid status or evidence. Do now what its "How it will be proven" says and write what you saw. If that cannot be done here, the criterion is `partial`: say what is missing and who can check it.

When it exits with 0, run `node "${CLAUDE_PLUGIN_ROOT}/scripts/mission.mjs" state "<file>" done` or `node "${CLAUDE_PLUGIN_ROOT}/scripts/mission.mjs" state "<file>" partial`:

- `done`: every criterion is resolved.
- `partial`: some criterion is partial or failed, and either a person accepted that or nothing more can be done within the approved scope. If more could be done, ask first: accept it, or correct it (`ultramarine:execute`, *Correction the user asks for*)? But one left `partial` as a rare case by `ultramarine:execute`'s *Review once* is told, never asked.

## README

Whoever keeps this code reads the README, not the Mission file. Bring the project's README up to date, in its language, or the user's if the README is new, and in a few lines, with what this Mission leaves:

- What changed for who uses it, and how to use it: only what the Result shows as `resolved`; a criterion `partial` or `failed` is written as pending or left out.
- Each limit of size, time or rate, with the number from the Result and the test or script in the repository that measured it (`ultramarine:execute`'s *Result*); any other limit is written as not measured.
- Each `Technical decision:` line still in effect: the choice, its cost from the Result if it measured it, otherwise as the line has it, and when to change it.

Write only from the Mission file and the code; add or change only these lines, and leave the rest of the README as it is. A Mission that leaves none of these writes nothing; create `README.md` only when there is something to write. An ADR only if the user asks, through `ultramarine:system-design`.

## Lessons

A Lesson would have changed what was done in this Mission and can apply again in another: look in the Log for failures, blockers and wrong assumptions. Zero is fine; the limit is 3.

They live in `docs/ultramarine/lessons.md`:

```
| ID | trigger | action | evidence | date | seen |
|---|---|---|---|---|---|
| L1 | <situation in which it applies> | <what to do> | <Mission and what happened in it> | <YYYY-MM-DD> | 1 |
```

If the trigger is already there, add this Mission to the evidence and 1 to `seen`, without a new row; if this Mission is already in the evidence, change nothing. Then run the script with `lessons "docs/ultramarine/lessons.md"`:

- **`proposal: L<n>`**: propose a project skill in `.claude/skills/<name>/`, or a change to the one the row already names: when it applies and what it says, worded so that it would have helped every time. Ask for the name of who approves, and write it only with that. Note the outcome in the action cell: `(skill refused at seen 2)` or `(skill: <name>)`, and propose again only if `seen` grew since. The answer comes after the delivery, so commit the note and the skill on the Mission branch then.
- **A Lesson's skill whose trigger can no longer happen**: propose removing it, never without a named yes.
- **More than 30**: merge rows that say the same or retire those that no longer apply, and tell the user which.

If a Lesson would help any project, show the user a text for Ultramarine, without names, data or code of this client. Do not write in the plugin's folder.

## Deliver

1. On the Mission branch, commit the Mission file, the README if this Mission changed it and, if they exist, `lessons.md` and `recon.md`, by name. Never commit `docs/ultramarine/campaigns/`. If that branch is gone, create one from the default branch.
2. If there is no remote, say that the branch is only local, and end here.
3. Push the Mission branch, and open the PR with the criteria and their results, only if `authorizes` includes each one. First look at what the push publishes: `git log <remote>/<base>..HEAD`, where the base is the `Base:` of the plan or the default branch (use the local one if the remote does not have it). If any commit is not of this Mission, push nothing: say which, and ask. Name the remote and the branch in the command. Never force. The title has no quotes, `$` or backticks, and the body goes on standard input, so that the shell runs nothing it quotes:

```bash
gh pr create --base <base> --title "<title>" --body-file - <<'PR_BODY_END'
<criteria and results, with each `E1` line they cite>
PR_BODY_END
```

Merge, deploy, publishing, migration of a shared database and data deletion are never covered by the sign-off, even if `authorizes` mentions them. If the user wants one, ask a single question that names the action and the target, and wait.

## Report

Start with what is not solved, not delivered or needs a person, each thing told to the user as *What cannot be done here* of `${CLAUDE_PLUGIN_ROOT}/references/questions.md`, and each fact the result depends on that is still `(ask again)` or got "I do not know", with the value used, or what does not work until it is set, and where to change it; each hole left for someone outside this project to close, with who must do it, how to check it and what anyone can do until then, as Assumptions says; for each pending check, say how to do it and ask the user to come back with the result. Next, any choices that the Log says were made during the execution. Then the result of each criterion in one line, where the code is (branch, push, PR), whether the README changed, the Lessons and any skill proposal.

Last, one sentence in the voice of `${CLAUDE_PLUGIN_ROOT}/references/voice.md`.
