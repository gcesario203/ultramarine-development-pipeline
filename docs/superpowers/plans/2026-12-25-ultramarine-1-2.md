# Ultramarine 1.2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Keep what measured sessions showed to work (a list of assumptions the user corrects, open questions, the security review), make the rest proportional, give technical choices a justified place before the sign-off, and remove pieces that never ran or got in the way.

**Architecture:** Prose changes to the plugin's skills, agents and references, one new command in `scripts/mission.mjs`, narrower rules in `hooks/guard.mjs`. Every rule lives in one place and is pinned by a test in the repo's fixed-phrase style (`tests/plugin.test.mjs`), as today.

**Tech Stack:** Markdown skills and agents of a Claude Code plugin; Node 24 scripts and `node --test`.

**Spec:** the decisions below, approved by the user on 2026-12-24 and 2026-12-25 (name not given). They come from measured sessions of the plugin; the measurements are not part of this plan.

## Approved decisions (the spec)

- D1 Keep `ultramarine:security-reviewer` as it is.
- D2 Before work starts, every level (Patrol, Mission, Campaign) states the assumptions it is about to act on that concern the user's business, as a short list the user can correct. Sessions where this list was shown got corrections that changed the result; sessions without it did not.
- D3 A question whose answer is the user's is asked openly first. A recommendation that follows never offers a default that throws away information the user may need (for example, showing a value rounded or truncated when it could be shown as given).
- D4 A review of work against a written request (an issue, a ticket, a spec) reads the request and the work, lists what the request leaves open as assumptions, asks, and waits before the verdict. The 1.1.3 escape "and the repository does not settle" does not apply to a review.
- D5 `ultramarine:recon` merges into `ultramarine:intermission`. The map file `docs/ultramarine/recon.md` stays; intermission writes or refreshes it.
- D6 The loose guides folder (`references/guides/` and its `INDEX.md`) goes away; each guide moves to the piece that runs when its subject comes up. The seven architecture guides (`code-design`, `hexagonal`, `modularization`, `integrations`, `saga`, `outbox`, `expensive-reads`) become references of `ultramarine:system-design`, read by it when they match the choice at hand. Three become one-line rules of `ultramarine:plan`: proof (`testing`), dependencies (`dependencies`), repetition (`idempotency-and-locks`, which the security reviewer also checks on the risk floor). Three become one line where their subject happens: method (`development-driver`) in `ultramarine:intermission`, logs and metrics (`observability`) in `ultramarine:plan`, branching and versions (`git-flow`) in `ultramarine:finish`.
- D7 Every technical choice with real alternatives becomes one line of the Mission file before the sign-off: the choice, the simpler alternative set aside, its cost, and the sign to change it.
- D8 `ultramarine:system-design` runs inside a Mission, after the questions and before the plan, when the Mission creates a new service or module or changes how parts connect. Its result goes into the Mission file and the sign-off; it writes an ADR only if the user asks.
- D9 `ultramarine:security-guard` runs inside a Mission when it touches the risk floor (authentication, money, personal data, migration), on the part the Mission will change, before the plan.
- D10 `ultramarine:reviewer` runs on `sonnet`. For each criterion it names the test that proves it; a criterion with no such test, or with a finding against it, is a BLOCKER, never a NOTE.
- D11 The Mission file and plan are proportional: a small Mission carries only assumptions, decisions, criteria and tasks, about 600 words at most; a large one keeps today's form.
- D12 `hooks/guard.mjs` no longer blocks removing the session's own scratch under the system temporary folder (`rm -rf`, `git worktree remove`) nor read-only operations; it still blocks the rest it blocks today.
- D13 The plugin's own commands are simple and literal: no shell variables around `mission.mjs`, no `sed -i` on the Mission file. The state of a Mission changes through a `mission.mjs` command.
- D14 The Visto (sign-off) stays as it is.

## Global Constraints

- Plugin text in English; words shown to the user in the user's language (RNF-2).
- Each skill at most 1,500 words (RNF-4); `MAX_WORDS` in `tests/plugin.test.mjs` already says 1500.
- One rule, one place: a skill cites `references/questions.md` (*How to ask*) instead of restating it.
- Node 24, no new packages. Tests run one file at a time: `node --test --test-concurrency=1 tests/<file>.test.mjs`.
- No paid evals and no `claude` process while implementing. Eval files under `plugins/ultramarine/evals/` may change text only.
- Never open `bench/`, `tests/bench*.mjs`, `tests/fixtures/bench/`, `docs/benchmarks/` or `bench/results/`.
- Version 1.2.0 in `plugins/ultramarine/.claude-plugin/plugin.json`; decisions recorded in `docs/fredo/ultramarine-pipeline/requirements.md` as Q36 onwards with "aprovado pelo usuário em 2026-12-25 (nome não informado)"; ADR 0002 superseded in part by a new ADR 0003.

## Review Focus

- A one-line question in a Patrol must still get at most one question, not an assumptions questionnaire — test in Task 1.
- A Mission with no technical alternative must not invoke `system-design`, and a Mission that only changes a field must not count as "a new module" — test in Task 3.
- `guard.mjs` must still block `rm -rf` outside the temporary folder, and `git worktree remove --force` of a path inside the repository — test in Task 6.
- Mission files written by 1.1.x (state edited by hand) must still parse and pass `gate` — test in Task 7.
- A small Mission on the risk floor keeps `security-guard` and the security reviewer even when its file is short — test in Task 4.

---

### Task 1: Assumptions everywhere, open questions, a review that asks

**Files:**
- Modify: `plugins/ultramarine/references/questions.md` (*How to ask*)
- Modify: `plugins/ultramarine/skills/start/SKILL.md` (section 2, Patrol)
- Test: `tests/plugin.test.mjs`

**Interfaces:**
- Produces: a subsection of *How to ask* titled `Assumptions` that every level cites by name, and the Patrol rule for a review.

- [ ] **Step 1: Write the failing tests** in `tests/plugin.test.mjs`:
  - `test('How to ask has an Assumptions rule every level cites')`: `section(questionsText, '## How to ask')` matches `/### Assumptions/` and `/the user can correct/i`; `start` (Patrol and Campaign), `intermission` and `define` each match `/Assumptions.*How to ask|How to ask.*Assumptions/s`.
  - `test('a recommendation never throws information away')`: *How to ask* matches `/never .*(drops|throws away|loses) information/i`.
  - `test('a review against a written request lists what it leaves open and waits')`: Patrol in `start` matches `/review/i`, `/written request/i`, `/wait/i`, and the review sentence does not contain `repository does not settle`.
  - `test('a one-line question keeps at most one question')`: Patrol still matches `/at most one question/`.
- [ ] **Step 2: Run** `node --test --test-concurrency=1 tests/plugin.test.mjs`; expected: the three new tests FAIL, the fourth passes.
- [ ] **Step 3: Write the rules.** *How to ask* gains `### Assumptions`: before acting, list the assumptions about the user's business the work rests on, each one line, so the user can correct them; a bare "yes" confirms none (as the existing "yes" rule says). It also gains the D3 sentence. Patrol: a review of work against a written request reads both, lists what the request leaves open as assumptions, asks up to 3 as *How to ask* says, and waits before the verdict; other Patrols keep "at most one question" and the 1.1.3 rule.
- [ ] **Step 4: Run** the same command; expected: all pass.
- [ ] **Step 5: Commit** `feat: every level shows its assumptions, and a review asks before its verdict`.

### Task 2: Intermission absorbs recon

**Files:**
- Delete: `plugins/ultramarine/skills/recon/SKILL.md`
- Modify: `skills/intermission/SKILL.md`, `skills/define/SKILL.md`, `skills/plan/SKILL.md`, `skills/start/SKILL.md`, `skills/system-design/SKILL.md` (every `ultramarine:recon` reference)
- Modify: `plugins/ultramarine/evals/recon-first-time/`, `evals/recon-reuse/` (rename to `intermission-map-first-time`, `intermission-map-reuse`, text only)
- Test: `tests/plugin.test.mjs` (`PHASES` drops `recon`)

**Interfaces:**
- Produces: intermission writes or refreshes `docs/ultramarine/recon.md` with the same headings as today's recon template (Structure, Commands, Main routines, Existing documentation, Risks, Models by role) when it is missing or older than the code it reads.

- [ ] **Step 1: Failing tests:** `test('recon lives in intermission')`: no file `skills/recon/SKILL.md`; no skill text contains `ultramarine:recon`; intermission contains each of the six headings and `docs/ultramarine/recon.md`. Update `PHASES`.
- [ ] **Step 2: Run** plugin tests; expected FAIL.
- [ ] **Step 3: Move** the recon rules into intermission (read manifests, CI, entry points and README; mark commands not run as not verified; the map's headings; refresh rule), delete the skill, replace each reference.
- [ ] **Step 4: Run** plugin, mission and guard tests; expected PASS.
- [ ] **Step 5: Commit** `refactor: intermission maps the project; recon is gone`.

### Task 3: Technical decisions, system-design and security-guard inside a Mission

**Files:**
- Modify: `plugins/ultramarine/references/mission-template.md` (Decisions section)
- Modify: `skills/intermission/SKILL.md`, `skills/plan/SKILL.md`, `skills/system-design/SKILL.md`, `skills/security-guard/SKILL.md`
- Test: `tests/plugin.test.mjs`

**Interfaces:**
- Produces: the decision line format, exactly: `Technical decision: <choice> — instead of <simpler alternative> — costs <cost> — change when <sign>`.
- Produces: the trigger phrases, exactly: system-design "creates a new service or module, or changes how parts connect"; security-guard "touches authentication, money, personal data or a migration".

- [ ] **Step 1: Failing tests:**
  - `test('a technical choice is one justified line before the sign-off')`: the template and `plan` contain the exact decision line format; `plan` says it is shown in the sign-off request.
  - `test('system-design runs in a Mission only when the design changes')`: intermission names `ultramarine:system-design` with the exact trigger phrase, after the questions and before `ultramarine:plan`, and says a Mission with no technical alternative does not invoke it; system-design says that inside a Mission its result goes to the Mission file and it writes an ADR only if asked.
  - `test('security-guard runs in a Mission on the risk floor')`: intermission names `ultramarine:security-guard` with the exact trigger phrase, on the part the Mission changes, before the plan; security-guard's description allows being invoked by a Mission.
- [ ] **Step 2: Run**; expected FAIL.
- [ ] **Step 3: Write** the triggers and the line; keep system-design's "smallest design that meets the numbers".
- [ ] **Step 4: Run** plugin tests; expected PASS.
- [ ] **Step 5: Commit** `feat: technical choices justified before the sign-off; design and security run in a Mission when they apply`.

### Task 4: A proportional Mission file; risks become criteria

**Files:**
- Modify: `plugins/ultramarine/references/mission-template.md`, `skills/plan/SKILL.md`, `skills/intermission/SKILL.md`
- Test: `tests/plugin.test.mjs`

**Interfaces:**
- Produces: "small Mission" defined in `plan` as: one delivery of at most 3 tasks, touching no risk floor beyond what security-guard already reviewed; its file keeps only Assumptions, Decisions, Criteria and Tasks, about 600 words at most.

- [ ] **Step 1: Failing tests:** `test('a small Mission file is short')`: `plan` contains the small-Mission definition and `600 words`; `test('risks found while reading become criteria')`: intermission or plan says each risk found becomes a criterion with its test; `test('a short file keeps the security steps')`: `plan` says a small Mission on the risk floor still runs security-guard and the security reviewer.
- [ ] **Step 2: Run**; expected FAIL.
- [ ] **Step 3: Write** the rules; the template marks which sections a small Mission omits.
- [ ] **Step 4: Run**; expected PASS.
- [ ] **Step 5: Commit** `feat: the Mission file is proportional to the Mission`.

### Task 5: The reviewer checks each criterion against its test

**Files:**
- Modify: `plugins/ultramarine/agents/reviewer.md`, `skills/execute/SKILL.md`
- Test: `tests/plugin.test.mjs`

- [ ] **Step 1: Failing tests:** `test('the reviewer runs on sonnet and blocks a criterion without its test')`: reviewer front matter `model: sonnet`; body says for each criterion name the test that proves it, and that a criterion with no test or with a finding against it is a BLOCKER; `execute` says such a BLOCKER stops the delivery like any other. `security-reviewer` stays `model: opus`.
- [ ] **Step 2: Run**; expected FAIL.
- [ ] **Step 3: Write** the change.
- [ ] **Step 4: Run**; expected PASS.
- [ ] **Step 5: Commit** `feat: the reviewer ties every criterion to a test, on sonnet`.

### Task 6: Guides move to their owners; guard stops false alarms

**Files:**
- Move: `plugins/ultramarine/references/guides/{code-design,hexagonal,modularization,integrations,saga,outbox,expensive-reads}.md` to `plugins/ultramarine/skills/system-design/references/` (content unchanged except links between them)
- Delete: `plugins/ultramarine/references/guides/` (the remaining six files and `INDEX.md`)
- Modify: `skills/system-design/SKILL.md` (a table: trigger to reference file, read when it matches), `skills/plan/SKILL.md` (rules: proof, dependencies, repetition, logs and metrics), `skills/intermission/SKILL.md` (method), `skills/finish/SKILL.md` (branching and versions), `agents/security-reviewer.md` (repetition on the risk floor), evals that name a guide (`plan-skips-guide`, `plan-saga-outbox`, `plan-hexagonal`, `plan-crud-layers`, `plan-new-package`, `plan-package-in-use`, `plan-slow-list`, `plan-no-retry`, `plan-personal-cache`; text only)
- Modify: `plugins/ultramarine/hooks/guard.mjs`
- Test: `tests/plugin.test.mjs`, `tests/guard.test.mjs`

**Interfaces:**
- Produces: the one-line rules, each in the skill named: plan — proof (each criterion has a test that fails if the behaviour is missing), dependencies (no new package for what a few lines do; a package already in the project is used as the project uses it), repetition (an operation that can arrive twice or at once is made idempotent or locked), logs and metrics (only when a criterion or the user asks, or the Mission exists because a production problem could not be explained); intermission — method (if the user or the project asks for TDD, BDD or contract first, the tasks follow it; otherwise one test per criterion); finish — branching and versions (the Mission's branch and PR are settled; a new branching or versioning strategy is a Mission of its own).

- [ ] **Step 1: Failing tests:** plugin: no directory `references/guides/`; the seven files exist under `skills/system-design/references/` and `system-design` names each one with its trigger; no skill or eval text contains `guides/` or `INDEX.md`; each one-line rule appears in its skill; `security-reviewer` mentions repetition on the risk floor. Guard (`tests/guard.test.mjs`): allowed — `rm -rf <os.tmpdir()>/x`, `git worktree remove --force <os.tmpdir()>/wt`, `git status`, `git diff`; still blocked — `rm -rf ./src`, `rm -rf /`, `git worktree remove --force ./wt` inside the repo, and every command blocked today.
- [ ] **Step 2: Run** plugin and guard tests; expected FAIL.
- [ ] **Step 3: Move and write.** In `guard.mjs`, allow a removal only when every target path resolves under `os.tmpdir()`.
- [ ] **Step 4: Run** both files; expected PASS.
- [ ] **Step 5: Commit** `refactor: each guide moves to the piece that runs when it applies; guard allows the session's own scratch`.

### Task 7: Literal commands and a state command

**Files:**
- Modify: `plugins/ultramarine/scripts/mission.mjs`
- Modify: `skills/execute/SKILL.md`, `skills/finish/SKILL.md`, `skills/intermission/SKILL.md` (every "set `state: …`")
- Test: `tests/mission.test.mjs`, `tests/plugin.test.mjs`

**Interfaces:**
- Produces: `node "${CLAUDE_PLUGIN_ROOT}/scripts/mission.mjs" state "<file>" <draft|approved|executing|stopped|partial|done>` rewrites only the `state:` line, refuses an unknown state or a missing line with a message, and keeps the usage line in step.

- [ ] **Step 1: Failing tests:** mission: `state` changes only that line; unknown state exits non-zero with `unknown state`; a file written by 1.1.x passes `gate` before and after. Plugin: no skill text contains `sed -i`, `$(`, or a shell variable before `mission.mjs`; every state change in a skill uses the `state` command.
- [ ] **Step 2: Run** mission and plugin tests; expected FAIL.
- [ ] **Step 3: Implement** `state` and replace the prose.
- [ ] **Step 4: Run** mission, plugin and guard tests; expected PASS.
- [ ] **Step 5: Commit** `feat: mission.mjs changes a Mission's state; skills use literal commands`.

### Task 8: Record the release

**Files:**
- Modify: `plugins/ultramarine/.claude-plugin/plugin.json` (1.2.0), `docs/fredo/ultramarine-pipeline/requirements.md` (Q36 onwards, one per decision D1–D14 not already recorded, with the approval line), `CONTEXT.md` (term for an Assumption if new)
- Create: `docs/adr/0003-premissas-e-peso-medido.md` (supersedes ADR 0002 in what concerns guides; keeps "few skills")
- Test: `tests/plugin.test.mjs` (version and ADR existence, if the repo pins them)

- [ ] **Step 1:** add or update the pinning tests the repo keeps for version and records; run; expected FAIL.
- [ ] **Step 2:** write the records.
- [ ] **Step 3:** run plugin, mission and guard tests; expected PASS.
- [ ] **Step 4: Commit** `docs: Ultramarine 1.2.0, its decisions and ADR 0003`.
