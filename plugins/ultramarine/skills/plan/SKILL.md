---
name: plan
description: Planning phase of Ultramarine. Use when a Mission has its criteria settled and needs an approach, tasks and the human sign-off before any code.
---

# Plan

No code changes in this phase.

Find the Mission: `node "${CLAUDE_PLUGIN_ROOT}/scripts/mission.mjs" list --all` prints them. If it cannot run, look in `docs/ultramarine/missions/`. If more than one fits, ask. If on another branch, switch before editing; if uncommitted changes block that, say which and stop.

- **`draft` without a plan**: start here.
- **`draft` with the plan written**: apply the *Rules* to its criteria and tasks, then start at "Gaps the change opens".
- **`approved`, `executing`, `stopped` or `partial`**: if the plan must change, edit it there and ask for the sign-off again; changed work gets a new task ID. If only the sign-off is invalid or older than the plan, show the plan as it is and ask for a new one; say first any code already written, and write no more before the answer. Touch nothing below the marker.
- **No Mission, no criteria, or `route: full` without a plan**: invoke `ultramarine:define`.

If this session's model is weaker than the `strong` of `docs/ultramarine/recon.md`, say so and continue.

## Gather

- **Code**: what the Mission touches, starting from `recon.md`, if any.
- **Lessons**: if `docs/ultramarine/lessons.md` exists, use only rows whose trigger matches, citing their IDs in the approach or, in a small Mission, under *Assumptions*.
- **Technical decisions**: every technical choice with a real alternative has its `Technical decision:` line, in the form of the template: system-design's, or one you write here; shown in the sign-off request.
- **Screen**: if the Mission creates or redesigns one, invoke `ultramarine:ui-ux-handler` once, only to decide; reuse decisions already in the file. The task that builds the screen lists the states, texts and components it must have: its builder receives only the task. What the skill proposes goes to Assumptions as `Decision:`, or `Decision: (new)` for a business choice nobody was asked about.

## Write

Fill the Plan section, above the marker, short, in the user's language:

- **Scale**: a proof of concept, or how many users and how much data? If nobody said, assume the smallest that fits, under Assumptions, as `Unanswered: (new)` unless it was asked or the user called this skill directly. Design no bigger than that.
- **Approach** (not in a small Mission): what will be done and why, including the rules below and those of a Lesson.
- **Rejected alternative** (not in a small Mission): one real option and why it lost.
- **Base**: the Mission branch starts from the default branch, so check that what the plan uses exists there. If it depends on unmerged work, add `Base: <branch>` with the reason.
- **Tasks**: one line each in this shape, then a sentence on what changes.

```
T1 | src/a.mjs, test/a.test.mjs | depends on: none | tier: light | proves C1
```

Tiers: `light` leaves nothing to decide, `standard` needs judgment, `strong` has a costly mistake or an uncertain path. Copy the models line from `recon.md` to `models`.

**Size of the file**: a small Mission is one delivery of at most 3 tasks, touching no risk floor beyond what `ultramarine:security-guard` already reviewed. Its file keeps only Assumptions (with its decision lines), Criteria and Tasks, 600 words at most: leave the sections the template marks "omit in a small Mission" empty, headings kept. A small Mission on the risk floor still runs `ultramarine:security-guard` and the security reviewer.

**Rules**, each one line:

- **Proof**: each criterion a test can prove has one that fails if the behavior is missing; an observation only where no test can.
- **Accepted recommendation**: the least the result must do; an accepted limit is exact. Its criterion says what the person can do with the result, and may add what serves that purpose at little cost: each addition is a `Decision: (new)`. A new ability is a question or stays out.
- **Messages**: each failure the Mission adds or changes has, in its criterion, a message with what happened, where, the stretch the person gave that caused it, quoted (a line, column or field alone is not enough; its test looks for the stretch), and what is accepted or what to do next; never internals, nor whether another person's account or data exists. They may see again what they gave, except a secret; a record, or a message that others read, has no personal data or secret. If nothing given caused it, quote nothing; name anything missing. Shorten a long stretch. An internal failure is also recorded.
- **Method**: if the user or the project asks for TDD, BDD or contract first, the tasks follow it; otherwise one test per criterion.
- **Dependencies**: no new package for what a few lines do; one already in the project is used as the project uses it.
- **Performance**: when the user gave a size, time or rate, a criterion with that number, no tighter, and a test at that size or the largest the machine can run, with the reason, its proof as `ultramarine:execute`'s *Result* says; each decision's cost as the `Technical decision:` line of `${CLAUDE_PLUGIN_ROOT}/references/mission-template.md` says.
- **Repetition**: an operation that can arrive twice or at once is made idempotent or locked.
- **Logs and metrics**: only when a criterion or the user asks, or the Mission exists because a production problem could not be explained, or for an internal failure (*Messages*).

**Risks**: each risk found while reading the code or reported by system-design becomes a criterion with the test that proves it, not a note; security-guard's findings follow the rule in `ultramarine:security-guard`.

Doubts that change something go to Assumptions as `${CLAUDE_PLUGIN_ROOT}/references/questions.md` says.

## Review once

Reread the plan as its executor, without this conversation. Does a task prove every criterion? Do independent tasks stay out of each other's files? Is anything missing that forces a guess, or without a criterion? Fix it.

## Gaps the change opens

Before every sign-off, combine each new ability with what the same person can already do: what becomes possible or easier, and what else reads what changes? When the fix is in the code the tasks touch or beside it, the plan closes the gap, keeping what was asked (*How to ask* of `${CLAUDE_PLUGIN_ROOT}/references/questions.md`), with a criterion that proves it. One left open, or closed at the cost of something asked, is a `Decision: (new)`, with its consequence and what closing costs. An older problem that gets no worse is only told.

## Ask for the sign-off

Recommend `chapter` with 8+ tasks, at least 3 independent, with no common file; otherwise `individual`.

In one message (in Portuguese, the sign-off is the Visto), show:

1. At the top, each `(new)` and `(yes only)`, named as such, and each `(ask again)` as a direct question. Then, if `route: direct`, the level, with the reason if it changed, what you understood and the criteria.
2. The approach, tasks and each gap they close, in a few lines, with the file's path; *What the Mission will not do* of `${CLAUDE_PLUGIN_ROOT}/references/questions.md` and its *Dividing a large Mission*.
3. Each `Technical decision:` line, as the Mission file has it. Every other assumption and risk. Signing accepts them. Set apart, unless named above, each `Decision:`, which the user decides by signing, each `Unanswered:`, still open, and the older problems you found.
4. What the sign-off authorizes: commits on an own branch, push and PR, unless they leave these out. Name any `Base:`, why, and that a push also publishes its commits. Merge, deploy, publishing, migration of a shared database, data deletion and change of scope are never included.
5. Ask the **name** of who approves and the mode: `individual`, this session does the tasks one by one; `chapter`, up to 3 agents work in parallel. Recommend one and say the name alone accepts it.

Then wait. **Only an answer to this message signs the plan.** An approval, name or mode given before it, even with the answers, does not: ask anyway. If the request named the approver, show that name in the question, and a yes to it is enough.

The answer may be:

- **A yes, with no name in it or in your question**: not a sign-off yet. Ask only for the name. Never offer or accept one from git, the system, an e-mail or the map confirmation.
- **A change**, a fact's value included, or one you made after showing the plan: edit it, show what changed and ask again; *What cannot be done here* of `questions.md` is another case.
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
