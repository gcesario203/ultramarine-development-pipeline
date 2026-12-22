---
name: plan
description: Planning phase of Ultramarine. Use when a Mission has its criteria settled and needs an approach, tasks and the human sign-off before any code. Writes the plan in the Mission file, reviews it once and asks for the sign-off.
---

# Plan

Choose how to solve it, and let a person decide whether it goes ahead. No code changes in this phase.

Find the Mission: `node "${CLAUDE_PLUGIN_ROOT}/scripts/mission.mjs" list --all` prints them as state, branch, path and title. If it cannot run, look in `docs/ultramarine/missions/`. If more than one fits and the conversation does not say which, ask. If it is on another branch, switch to it before editing, because the copy there is the current one; if uncommitted changes block the switch, stop and say which.

- **`draft` without a plan**: follow this skill from the start.
- **`draft` with the plan already written**: the session ended before the sign-off. Go straight to it.
- **`approved`, `executing`, `stopped` or `partial`, and the plan must change**: edit the plan in the same file and ask for the sign-off again, with name and mode. The old one covered the old text. Work that changes or must be corrected gets a new task ID, because execution skips the IDs already done. Leave what is below the marker as it is.
- **No Mission, or no criteria**: invoke `ultramarine:define`.

Writing a plan deserves the `strong` model from `docs/ultramarine/recon.md`. If this session runs a weaker one, say so in one line.

## Gather

- **Code**: what the Mission touches, starting from `recon.md` if there is one.
- **Guides**: read `${CLAUDE_PLUGIN_ROOT}/references/guides/INDEX.md`, then only the Guides in that folder whose trigger matches this Mission. None may match.
- **Lessons**: if `docs/ultramarine/lessons.md` exists, use only the rows whose trigger matches, and cite their IDs in the plan.

Settle now any assumption that the code or the documentation can answer.

## Write

Fill the Plan section, above the marker, in the user's language and readable in a few minutes:

- **Scale**: a proof of concept, or how many users and how much data? If nobody said, assume the smallest that fits and list it under Assumptions. Design for that scale, not for a bigger one.
- **Approach**: what will be done and why, including the rules a Guide or a Lesson imposes here.
- **Rejected alternative**: one real option and the reason it lost.
- **Base**: the Mission branch will start from the project's default branch, so check that what the plan uses exists there. If it depends on work not merged yet, add a line `Base: <branch>` with the reason. Without need, add nothing.
- **Tasks**: one line each in this shape, followed by a sentence on what changes. Each ends in something that can be checked.

```
T1 | src/a.mjs, test/a.test.mjs | depends on: none | tier: light | proves C1
```

Tiers: `light` when the task leaves nothing to decide, `standard` when it needs judgment, `strong` when a mistake is costly or the path is uncertain. Copy the line of models from `recon.md` to `models` in the frontmatter.

New doubts go to Assumptions, with what changes if they are wrong. Leave out the ones that would change nothing: a long list hides the assumption that matters.

## Review once

Reread the plan as someone who will execute it without this conversation. Does every criterion have a task that proves it? Do independent tasks stay out of each other's files? Is anything missing that would force a guess, or present without a criterion asking for it? Fix what you find and move on. Do not review again or call a reviewer: more rounds polish the text, and the next useful opinion is the user's.

## Ask for the sign-off

The mode to recommend is `chapter` with 4 or more tasks, at least 2 of them independent and with no file in common; otherwise `individual`.

In one message (in Portuguese, the sign-off is the Visto), show:

1. If the frontmatter says `route: direct`, first the level, with the reason if it changed, what you understood and the criteria.
2. The approach and the tasks, in a few lines, with the path of the file.
3. Every assumption and risk. Signing accepts them.
4. What the sign-off authorizes: commits on an own branch, push and PR, unless they prefer to leave push and PR out. If there is a `Base:`, say that a push also publishes the commits of that branch. Merge, deploy, publishing, migration of a shared database, data deletion and change of scope are never included; each is asked for when its time comes.
5. One question: the **name** of who approves and the mode, saying in a few words what each one is: `individual`, this session does the tasks one by one; `chapter`, up to 3 agents work in parallel. Recommend one. Say that the name alone accepts the recommended mode.

Then wait. How to treat the answer:

- **A yes without a name**: not a sign-off yet. Ask only for the name. The record must show a person who chose to answer for this plan, so a name from git, the system, an e-mail or the confirmation of the map does not count.
- **A change**: edit the plan, show what changed and ask again. An approval counts only for the text it was given to.
- **Another mode**: the choice is theirs. Record it.
- **The other route**: invoke `ultramarine:intermission`, which changes it.

With the name, record the approval in the Bash tool, keeping `EOF` quoted:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/mission.mjs" approve "<file>" <<'EOF'
name: <name>
mode: <individual|chapter>
authorizes: <what was authorized, in plain words, on one line>
EOF
```

The script stores a hash of everything above the marker, so later edits there cancel the sign-off, and adds a `sign-off:` line to the Log, from which failures and reviews are counted again. If it fails, show the error; never fill in the approval fields by hand. If it succeeds, invoke `ultramarine:execute`.
