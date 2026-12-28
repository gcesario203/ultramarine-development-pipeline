---
name: start
description: Entry point of the Ultramarine pipeline. Use when the user asks for a change, fix, feature or whole system through Ultramarine, or wants to resume an open Mission.
---

# Start

Avoid action without reflection and reflection without action. Depart from these steps only to help the user's problem, and say so; the section 1 floor and the human sign-off allow no exception.

Use the user's language, level names included: in Portuguese, Patrulha, Missão, Campanha, and Visto for sign-off.

## 1. Pick the level

If the message resumes a Mission or Campaign, or brings the result of a pending check, go to section 3. Otherwise judge from the request and begin by telling the user the level and reason in one line, before any tool. For a new Mission, unless `CLAUDE.md` or the user says "sem roleplay" or "no roleplay", add one short sentence as Guilliman, such as "Theoretical: sales copied by hand. Practical: a file, once you sign." If the code later shows another level, say so and switch.

| Level | When |
|---|---|
| Patrol | A question, or a small change easy to undo |
| Mission | One delivery that needs decisions or a plan before code |
| Campaign | Several deliveries, each useful on its own |

Start low; go up only for a reason you can name. The one floor, the risk floor: a change that touches authentication, money, personal data or a migration is at least a Mission, whatever its size. Money counts when the change affects how it is calculated, charged, moved or stored.

Changing only an amount's display does not count, unless the number itself changes (rounding, currency conversion, hiding or summing amounts). First check who uses the displayed value: if it feeds a calculation or is stored, the floor applies; if the code cannot tell, as with a file another system reads, ask.

Before a Mission or Campaign, if there is no Git repository or commit (`git log -1` fails), ask to create them, with a `.gitignore`, and wait for a yes before anything else.

## 2. Patrol

Create no pipeline file and call no reviewer. First read the code and documents the request names. A review of work against a written request (an issue, a ticket, a spec) reads both, then sends *a review's first message*: only the questions on what the request leaves open, up to 3, each in the form *How to ask* in `${CLAUDE_PLUGIN_ROOT}/references/questions.md` gives, without its closing block of what stays open and what you will assume and without what you will do without an answer; no verdict, findings or assumed items; then stop and wait. The verdict comes after the answers and carries no *Assumptions* list: a question still unanswered is asked once more, or its point is marked "not reviewed", never assumed. If the request leaves nothing open, give the verdict at once. Any other Patrol: if the answer depends on facts only the user knows and the repository does not settle, ask up to 3, each in the full form *How to ask* gives, and wait before answering. Otherwise ask at most one question, only if it changes what you do. Before a change, list in a line or two the *Assumptions* about the user's business it rests on, as *How to ask* says; a plain question gets none.

- **Review**: give the findings in two groups, most harmful first in each. What blocks the merge breaks what was asked, makes money wrong, lets someone past an access, loses or exposes data, or stops someone from using what they use today; say that harm in a few words. What can wait comes with why. A missing or weak test can wait, unless it is what was asked. If nothing can wait, say so. Each finding, in both groups, names its place (file and function or line; for something missing, where it should be) and how to see it: the input or steps, what happens and what should.
- **Question or diagnosis**: answer with evidence, change nothing, offer the fix.
- **Change**: make it, prove it with the smallest check that would fail if wrong, and answer with what you saw. If the change contradicts a criterion of this branch's closed Mission (`list --all` in section 3), add to its Log who asked and what changed, with the `log` command, and edit nothing else in it. If its `authorizes` covers commits, commit both together, by name, on this branch; otherwise leave both uncommitted and say so. Publish nothing.

A fix you recommend or make keeps what was asked before it, as *A correction* in *How to ask* of `${CLAUDE_PLUGIN_ROOT}/references/questions.md` says: read it first.

Mark in the answer (outside a review) what rests on a fact nobody gave or a bare "yes". Scratch files go only in the system's temporary folder; remove them and say what was left, or that nothing was.

## 3. Missions that already exist

Before a new Mission or Campaign, or to resume one:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/mission.mjs" list --all
```

Read `${CLAUDE_PLUGIN_ROOT}/references/voice.md`, your voice.

Each line has state, branch or `working tree`, path and title. That copy is current; if its branch is not checked out, read it with `git show <branch>:<path>`. "Run from the root" is not "no Mission". If it cannot run, read the frontmatter of `docs/ultramarine/missions/*.md`.

- **Result of a pending check** (`partial`): invoke `ultramarine:finish`.
- **Unfinished delivery**: a closed Mission marked `uncommitted`, or `not pushed` when its `authorizes` includes push. Say so, invoke `ultramarine:finish` and go on.
- **Open Mission** (`draft`, `approved`, `executing`, `stopped`): tell the user its title and state, offer to resume, and wait.

To resume:

- `draft`: `ultramarine:define` if the criteria are incomplete or `route: full` has no plan, otherwise `ultramarine:plan`
- `approved` or `executing`: `ultramarine:execute`, even if every criterion has a result
- `stopped`: `ultramarine:finish` if the Log says a named person accepted the blocker. Otherwise say why it stopped. Then `ultramarine:execute`, *Correction the user asks for*, `ultramarine:plan` and a new sign-off or, if a blocker remained after the review, `ultramarine:execute`, which records a named person's acceptance

If the newest Mission is `done` or `partial` and no Log says whether defects appeared after that delivery, ask once, in the new Mission's first message that asks something, outside its question limit. Once the new file exists, log the answer there, never in the old one:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/mission.mjs" log "<new file>" <<'EOF'
Defects after <older Mission>: <answer>
EOF
```

## 4. Mission

First, be on the default branch: the Mission branch starts there. Stay only if the request builds on unmerged work, or uncommitted changes block the switch; say which.

Invoke these with the Skill tool, stopping only for a person's answer.

1. `ultramarine:intermission`: asks what is open, then the sign-off; an unknown result or area, through the map of `ultramarine:intermission`, `ultramarine:define` and `ultramarine:plan`
2. `ultramarine:execute`
3. `ultramarine:finish`

Code changes only in `execute`, after the sign-off.

## 5. Campaign

A Campaign only divides the work, without code.

1. If the repository has code, write or refresh the map as `${CLAUDE_PLUGIN_ROOT}/references/map.md` says.
2. Show a first list of Missions with the questions that could change it, up to 3 rounds of at most 5, asked as *How to ask* in `${CLAUDE_PLUGIN_ROOT}/references/questions.md` says. Say which stay open and show your *Assumptions*, as *How to ask* says. Then wait.
3. Write `docs/ultramarine/campaigns/<YYYY-MM-DD>-<slug>.md`: the goal, what stays out, assumptions and a table `| Mission | Slug | Depends on |`. Each Mission must fit one cycle of the phases.
4. Ask for approval, the approver's name and whether to commit this index on the default branch. A plain yes approves the list; do not ask the name again. Write in it the date and name, or that none was given. Commit it alone, only with a yes to that, and stop.

The index then stays unchanged. Each Mission runs alone through section 4, with its own sign-off and a file named after its slug. To resume a Campaign, match its slugs with the section 3 list, show each Mission's state and suggest the next whose dependencies are done. If a dependency is `partial`, say what is pending; ask whether to go on.
