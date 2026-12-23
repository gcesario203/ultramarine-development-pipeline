---
name: plan
description: Planning phase of Ultramarine. Use when a Mission has its criteria settled and needs an approach, tasks and the human sign-off before any code. Writes the plan in the Mission file, reviews it once and asks for the sign-off.
---

# Plan

No code changes in this phase.

Find the Mission: `node "${CLAUDE_PLUGIN_ROOT}/scripts/mission.mjs" list --all` prints them. If it cannot run, look in `docs/ultramarine/missions/`. If more than one fits, ask. If it is on another branch, switch before editing; if uncommitted changes block that, stop and say which.

- **`draft` without a plan**: follow this skill from the start.
- **`draft` with the plan already written**: go straight to the sign-off.
- **`approved`, `executing`, `stopped` or `partial`, and the plan must change**: edit the plan in the same file and ask for the sign-off again, with name and mode. Changed or corrected work gets a new task ID: execution skips the IDs already done. Leave what is below the marker as it is.
- **No Mission, no criteria, or `route: full` without a plan**: invoke `ultramarine:define`.

Writing a plan deserves the `strong` model from `docs/ultramarine/recon.md`. If this session runs a weaker one, say so briefly and continue.

## Gather

- **Code**: what the Mission touches, starting from `recon.md` if there is one.
- **Guides**: read `${CLAUDE_PLUGIN_ROOT}/references/guides/INDEX.md`, then only the Guides whose trigger matches.
- **Lessons**: if `docs/ultramarine/lessons.md` exists, use only the rows whose trigger matches, and cite their IDs in the plan.
- **Screen**: if the Mission creates or redesigns one, invoke `ultramarine:ui-ux-handler` once, only to decide (its section 3), building nothing. The tasks carry its decisions; what it proposes goes to Assumptions as `Decision:`.

Settle now any assumption that the code or the documentation can answer.

## Write

Fill the Plan section, above the marker, short, in the user's language:

- **Scale**: a proof of concept, or how many users and how much data? If nobody said, assume the smallest that fits and list it under Assumptions. Design for that scale, no bigger.
- **Approach**: what will be done and why, including the rules of a Guide or Lesson.
- **Rejected alternative**: one real option and the reason it lost.
- **Base**: the Mission branch will start from the project's default branch, so check that what the plan uses exists there. If it depends on unmerged work, add a line `Base: <branch>` with the reason.
- **Tasks**: one line each in this shape, followed by a sentence on what changes. Each ends in something checkable.

```
T1 | src/a.mjs, test/a.test.mjs | depends on: none | tier: light | proves C1
```

Tiers: `light` when the task leaves nothing to decide, `standard` when it needs judgment, `strong` when a mistake is costly or the path is uncertain. Copy the line of models from `recon.md` to `models` in the frontmatter.

New doubts go to Assumptions, with what changes if they are wrong. Leave out those that would change nothing.

## Review once

Reread the plan as its executor, without this conversation. Does every criterion have a task that proves it? Do independent tasks stay out of each other's files? Is anything missing that would force a guess, or present without a criterion asking for it? Fix what you find. Do not review again or call a reviewer.

## Gaps the change opens

Before every sign-off, on both routes, take each new ability in sequence with what the same person can already do: what becomes possible or easier? When the fix is in the code that the tasks touch or right beside it, the plan closes the gap, unless that undoes the request, with a criterion that proves it. Leaving one open is the exception: mark it `Decision:` under Assumptions, with the consequence and the cost of closing it. An older problem that does not get worse is only told to the user.

## Ask for the sign-off

The mode to recommend is `chapter` with 4 or more tasks, at least 2 of them independent and with no file in common; otherwise `individual`.

In one message (in Portuguese, the sign-off is the Visto), show:

1. If the frontmatter says `route: direct`, first the level, with the reason if it changed, what you understood and the criteria.
2. The approach, the tasks and each gap they close, in a few lines, with the path of the file.
3. Every assumption and risk. Signing accepts them. Set apart each one marked `Decision:`, which the user decides by signing, and the older problems you found.
4. What the sign-off authorizes: commits on an own branch, push and PR, unless they leave push and PR out. If there is a `Base:`, name it, give the reason and say that a push also publishes the commits of that branch. Merge, deploy, publishing, migration of a shared database, data deletion and change of scope are never included; each is asked for when its time comes.
5. One question: the **name** of who approves and the mode, saying what each is: `individual`, this session does the tasks one by one, with its own model; `chapter`, up to 3 agents work in parallel. Recommend one and say that the name alone accepts it.

Then wait. The answer may be:

- **A yes without a name**: not a sign-off yet. Ask only for the name. A name from git, the system, an e-mail or the confirmation of the map does not count.
- **A change**: edit the plan, show what changed and ask again.
- **Another mode**: their choice. Record it.
- **The other route**: invoke `ultramarine:intermission` with `<file>` as argument, which changes it.

With the name, record the approval in the Bash tool, keeping `EOF` quoted:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/mission.mjs" approve "<file>" <<'EOF'
name: <name>
mode: <individual|chapter>
authorizes: <what was authorized, in plain words, on one line>
EOF
```

Later edits above the marker cancel the sign-off. If the script fails, show the error; never fill in the approval fields by hand. If it succeeds, invoke `ultramarine:execute`.
