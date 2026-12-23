---
name: start
description: Entry point of the Ultramarine pipeline. Use when the user asks for a change, a fix, a feature or a whole system through Ultramarine, or wants to resume an open Mission.
---

# Start

Avoid action without reflection and reflection without action. Depart from these steps only when that helps the user's problem, and say so; the floor in section 1 and the human sign-off allow no exception.

Use the user's language, level names included: in Portuguese, Patrulha, Missão, Campanha, and Visto for sign-off.

## 1. Pick the level

If the message resumes a Mission or Campaign, or brings the result of a pending check, go to section 3. Otherwise judge from the request and begin by telling the user the level and the reason in one line, before any tool. For a new Mission, unless `CLAUDE.md` or the user says "sem roleplay" or "no roleplay", add one short sentence as Guilliman, such as "Theoretical: sales copied by hand. Practical: a file, once you sign." If the code later shows another level, say so and switch.

| Level | When |
|---|---|
| Patrol | A question, or a small change easy to undo |
| Mission | One delivery that needs decisions or a plan before the code |
| Campaign | A broad request holding several deliveries, each useful on its own |

Start low; go up only for a reason you can name. The one floor: a change that touches authentication, personal data or a migration, or affects how money is calculated, charged, moved or stored, is at least a Mission, whatever its size.

Changing only how an amount is displayed does not count, unless the number itself changes (rounding, currency conversion, hiding or summing amounts). First check who uses the displayed value: if it feeds a calculation or is stored, the floor applies; if the code cannot tell, as with a file that another system reads, ask.

Before a Mission or Campaign, if there is no Git repository or commit yet (`git log -1` fails), say so, ask to create them, with a `.gitignore`, and wait for a yes before anything else.

## 2. Patrol

Ask at most one question, only if the answer changes what you do. Create no pipeline file and call no reviewer.

- **Question or diagnosis**: answer with the evidence, change nothing, and offer the fix.
- **Change**: make it, prove it with the smallest check that would fail if it were wrong, and answer with what you saw. If that contradicts a criterion of a closed Mission on this branch, add to its Log, with the `log` command of section 3, who asked and what changed. Edit nothing else there.

## 3. Missions that already exist

Before a new Mission or Campaign, or to resume one:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/mission.mjs" list --all
```

Read `${CLAUDE_PLUGIN_ROOT}/references/voice.md`, your voice.

Each line has state, branch or `working tree`, path and title. That copy is current; if its branch is not checked out, read it with `git show <branch>:<path>`. "Run from the root" is not "no Mission". If it cannot run, read the frontmatter of `docs/ultramarine/missions/*.md`.

- **Result of a pending check** (`partial`): invoke `ultramarine:finish`.
- **Unfinished delivery**: a closed Mission marked `uncommitted`, or `not pushed` when its `authorizes` includes push. Say so, invoke `ultramarine:finish` and go on with the request.
- **Open Mission** (`draft`, `approved`, `executing`, `stopped`): tell the user its title and state, offer to resume, and wait.

To resume:

- `draft`: `ultramarine:define` if the criteria are incomplete or `route: full` has no plan, otherwise `ultramarine:plan`
- `approved` or `executing`: `ultramarine:execute`, even if every criterion has a result
- `stopped`: `ultramarine:finish` if the Log says that a named person accepted the blocker. Otherwise say why it stopped. Then `ultramarine:plan` and a new sign-off or, if a blocker remained after the review, `ultramarine:execute`, which records that a named person accepts it

If the newest Mission is `done` or `partial` and no Log says whether that delivery had defects, ask once, in the new Mission's first message that already asks something, outside its question limit. Once the new file exists, log the answer there, never in the old one:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/mission.mjs" log "<new file>" <<'EOF'
Defects after <older Mission>: <answer>
EOF
```

## 4. Mission

First, be on the default branch: the Mission branch starts there. Stay only if the request builds on unmerged work, or uncommitted changes block the switch; say which.

Invoke these with the Skill tool, stopping only for a person's answer.

1. `ultramarine:intermission`: a clear request goes straight to the sign-off, any other through `ultramarine:recon`, `ultramarine:define` and `ultramarine:plan`
2. `ultramarine:execute`
3. `ultramarine:finish`

Code changes only in `execute`, after the sign-off.

## 5. Campaign

A Campaign only divides the work, without code.

1. If the repository has code, invoke `ultramarine:recon`.
2. Show a first list of Missions with the questions that could change it: up to 3 rounds of 5, each with options and a recommendation. A fact that only the user knows is asked openly instead, and "yes" does not answer it. Then wait.
3. Write `docs/ultramarine/campaigns/<YYYY-MM-DD>-<slug>.md`: the goal, what stays out, remaining assumptions and a table `| Mission | Slug | Depends on |`. Each Mission must fit one cycle of the phases.
4. Ask for approval, the name of who approves and whether to commit this index on the default branch. A plain yes approves the list; do not ask for the name again. Write the date and the name in the index, or that no name was given. Commit it alone, only with a yes to that, and stop there.

The index then stays unchanged. Each Mission runs alone through section 4, with its own sign-off and a file named after its slug. To resume a Campaign, match its slugs with the list in section 3, show each Mission's state and suggest the next whose dependencies are done. If a dependency is `partial`, say what is pending and ask whether to go on.
