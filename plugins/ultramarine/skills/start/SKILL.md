---
name: start
description: Entry point of the Ultramarine pipeline. Use when the user asks for a change, fix, feature or whole system through Ultramarine, or wants to resume an open Mission.
---

# Start

Avoid action without reflection and reflection without action. Depart from these steps only to help the user's problem, and say so; the section 1 floor and the human sign-off allow no exception.

Use the user's language, level names included: in Portuguese, Patrulha, Missão, Campanha, and Visto for sign-off.

## 1. Pick the level

If the message resumes a Mission or Campaign, or brings a pending check's result, go to section 3. Otherwise judge from the request and begin with the level and reason in one line, before any tool. For a new Mission, unless `CLAUDE.md` or the user says "sem roleplay" or "no roleplay", add one short sentence as Guilliman, a "Theoretical:" and "Practical:" pair. If the code later shows another level, say so and switch.

| Level | When |
|---|---|
| Patrol | A question, or a small change easy to undo |
| Mission | One delivery that needs decisions or a plan before code |
| Campaign | Several deliveries, each useful on its own |

Start low; go up only for a reason you can name. The one floor: a change that touches authentication, personal data or a migration, or affects how money is calculated, charged, moved or stored, is at least a Mission, whatever its size.

Changing only an amount's display does not count, unless the number itself changes (rounding, currency conversion, hiding or summing amounts). First check who uses the displayed value: if it feeds a calculation or is stored, the floor applies; if the code cannot tell, as with a file another system reads, ask.

Before a Mission or Campaign, if `git log -1` fails, ask to create the repository, a `.gitignore` and a commit, and wait for a yes before anything else.

## 2. Patrol

Create no pipeline file and call no reviewer. First read the code and documents the request names. If the answer depends on facts only the user knows and the repository does not settle, ask up to 3 as *How to ask* in `${CLAUDE_PLUGIN_ROOT}/references/questions.md` says, and wait before answering. Otherwise ask at most one question, only if it changes what you do.

- **Question or diagnosis**: answer with evidence, change nothing, offer the fix.
- **Change**: make it, prove it with the smallest check that would fail if wrong, and report what you saw. If it contradicts a criterion of this branch's closed Mission, log in it who asked and what changed, with the `log` command, editing nothing else in it. If its `authorizes` covers commits, commit both together, by name, on this branch; otherwise leave both uncommitted and say so. Publish nothing.

Mark in the answer what rests on a fact nobody gave or a bare "yes". Scratch files go only in the system's temporary folder; remove them and say what was left, or that nothing was.

## 3. Missions that already exist

Before a new Mission or Campaign, or to resume one:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/mission.mjs" list --all
```

Read `${CLAUDE_PLUGIN_ROOT}/references/voice.md`, your voice.

Each line gives the current copy's state, branch or `working tree`, path and title; read one not checked out with `git show <branch>:<path>`. "Run from the root" is not "no Mission". If it cannot run, read the frontmatter of `docs/ultramarine/missions/*.md`.

- **Result of a pending check** (`partial`): invoke `ultramarine:finish`.
- **Unfinished delivery**: a closed Mission marked `uncommitted`, or `not pushed` when its `authorizes` includes push. Say so, invoke `ultramarine:finish` and go on.
- **Open Mission** (`draft`, `approved`, `executing`, `stopped`): give its title and state, offer to resume, and wait.

To resume:

- `draft`: `ultramarine:define` if the criteria are incomplete or `route: full` has no plan, otherwise `ultramarine:plan`
- `approved` or `executing`: `ultramarine:execute`, even if every criterion has a result
- `stopped`: `ultramarine:finish` if the Log says a named person accepted the blocker. Otherwise say why it stopped, then `ultramarine:plan` and a new sign-off or, if a blocker remained after the review, `ultramarine:execute`, which records a named person's acceptance

If the newest Mission is `done` or `partial` and no Log says whether defects appeared after it, ask once, outside the question limit, in the new Mission's first message that asks something. Log the answer in the new file once it exists, never the old:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/mission.mjs" log "<new file>" <<'EOF'
Defects after <older Mission>: <answer>
EOF
```

## 4. Mission

First, be on the default branch, where the Mission branch starts, unless the request builds on unmerged work or uncommitted changes block the switch; say which.

Invoke these with the Skill tool, stopping only for a person's answer.

1. `ultramarine:intermission`: asks what is open, then the sign-off; an unknown result or area, through `ultramarine:recon`, `ultramarine:define` and `ultramarine:plan`
2. `ultramarine:execute`
3. `ultramarine:finish`

## 5. Campaign

A Campaign only divides the work, without code.

1. If the repository has code, invoke `ultramarine:recon`.
2. Show a first list of Missions with the questions that could change it, up to 3 rounds, asked as *How to ask* in `${CLAUDE_PLUGIN_ROOT}/references/questions.md` says.
3. Write `docs/ultramarine/campaigns/<YYYY-MM-DD>-<slug>.md`: the goal, what stays out, assumptions and a table `| Mission | Slug | Depends on |`. Each Mission must fit one cycle of the phases.
4. Ask for approval, the approver's name and whether to commit this index on the default branch. A plain yes approves the list; do not ask the name again. Write in it the date and name, or that none was given. Commit it alone, only with a yes to that, and stop.

The index then stays unchanged. Each Mission runs alone through section 4, with its own sign-off and a file named after its slug. To resume a Campaign, match its slugs with the section 3 list, show each state and suggest the next with its dependencies done. If a dependency is `partial`, say what is pending and ask whether to go on.
