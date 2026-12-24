---
name: plan
description: Planning phase of Ultramarine. Use when a Mission has its criteria settled and needs an approach, tasks and the human sign-off before any code.
---

# Plan

No code changes in this phase.

Find the Mission: `node "${CLAUDE_PLUGIN_ROOT}/scripts/mission.mjs" list --all` prints them. If it cannot run, look in `docs/ultramarine/missions/`. If more than one fits, ask. If it is on another branch, switch before editing; if uncommitted changes block that, stop and say which.

- **`draft` without a plan**: start here.
- **`draft` with the plan written**: go straight to the sign-off.
- **`approved`, `executing`, `stopped` or `partial`, and the plan must change**: edit the plan there and ask for the sign-off again, with name and mode. Changed work gets a new task ID: execution skips those done. Do not touch what is below the marker.
- **No Mission, no criteria, or `route: full` without a plan**: invoke `ultramarine:define`.

If this session runs a weaker model than the `strong` of `docs/ultramarine/recon.md`, say so briefly and continue.

## Gather

- **Code**: what the Mission touches, starting from `recon.md`, if any.
- **Guides**: read `${CLAUDE_PLUGIN_ROOT}/references/guides/INDEX.md`, then only the Guides whose trigger matches.
- **Lessons**: if `docs/ultramarine/lessons.md` exists, use only rows whose trigger matches, citing their IDs.
- **Screen**: if the Mission creates or redesigns one, invoke `ultramarine:ui-ux-handler` once, only to decide (its section 3), building nothing; reuse decisions already in the file. The task that builds the screen lists the states, texts and components it must have: its builder receives only the task. What the skill proposes goes to Assumptions as `Decision:`.

Settle now what the code or documentation can answer.

## Write

Fill the Plan section, above the marker, short, in the user's language:

- **Scale**: a proof of concept, or how many users and how much data? If nobody said, assume the smallest that fits, under Assumptions, marked `(new)` unless it was asked or the user called this skill directly. Design for that scale, no bigger.
- **Approach**: what will be done and why, including the rules of a Guide or Lesson.
- **Rejected alternative**: one real option and why it lost.
- **Base**: the Mission branch starts from the default branch, so check that what the plan uses exists there. If it depends on unmerged work, add a line `Base: <branch>` with the reason.
- **Tasks**: one line each in this shape, followed by a sentence on what changes. Each ends in something checkable.

```
T1 | src/a.mjs, test/a.test.mjs | depends on: none | tier: light | proves C1
```

Tiers: `light` leaves nothing to decide, `standard` needs judgment, `strong` has a costly mistake or an uncertain path. Copy the models line from `recon.md` to `models`.

Doubts that would change something go to Assumptions, with what changes if wrong. A business choice nobody was asked about enters only as `${CLAUDE_PLUGIN_ROOT}/references/questions.md` allows: `Decision: (new)`.

## Review once

Reread the plan as its executor, without this conversation. Does every criterion have a task that proves it? Do independent tasks stay out of each other's files? Is anything missing that would force a guess, or present without a criterion? Fix what you find, once, without a reviewer.

## Gaps the change opens

Before every sign-off, on both routes, take each new ability in sequence with what the same person can already do: what becomes possible or easier? When the fix is in the code the tasks touch or beside it, the plan closes the gap, unless that undoes the request, with a criterion that proves it. Leaving one open is the exception: `Decision: (new)` under Assumptions, with its consequence and the cost of closing it. An older problem that gets no worse is only told to the user.

## Ask for the sign-off

Recommend `chapter` with 4+ tasks, at least 2 independent, with no common file; otherwise `individual`.

In one message (in Portuguese, the sign-off is the Visto), show:

1. At the top, everything marked `(new)`, named as new. Then, if `route: direct`, the level, with the reason if it changed, what you understood and the criteria.
2. The approach, the tasks and each gap they close, in a few lines, with the file's path.
3. Every other assumption and risk. Signing accepts them. Set apart each `Decision:`, which the user decides by signing, each `Unanswered:`, still open, and the older problems you found.
4. What the sign-off authorizes: commits on an own branch, push and PR, unless they leave these out. If there is a `Base:`, name it, say why and that a push also publishes that branch's commits. Merge, deploy, publishing, migration of a shared database, data deletion and change of scope are never included; each is asked for later.
5. One question: the **name** of who approves and the mode, saying what each is: `individual`, this session does the tasks one by one, with its own model; `chapter`, up to 3 agents work in parallel. Recommend one and say the name alone accepts it.

Then wait. **Only an answer to this message signs the plan.** An approval, name or mode given before it, even with the answers to the questions, does not: ask anyway. If the request carries that name, a yes is enough.

The answer may be:

- **A yes without a name**: not a sign-off yet. Ask only for the name. A name from git, the system, an e-mail or the map confirmation does not count.
- **A change**, or one you made after showing the plan: edit it, show what changed and ask again.
- **Another mode**: record it.
- **The other route**: invoke `ultramarine:intermission` with `<file>` as argument.

With the name, record the approval in the Bash tool, keeping `EOF` quoted:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/mission.mjs" approve "<file>" <<'EOF'
name: <name>
mode: <individual|chapter>
authorizes: <what was authorized, in plain words, on one line>
EOF
```

Later edits above the marker cancel the sign-off. If the script fails, show the error; never fill the approval fields by hand. If it succeeds, invoke `ultramarine:execute`.
