---
name: start
description: Entry point of the Ultramarine pipeline. Use when the user asks for a change, a fix, a feature or a whole system through Ultramarine, or wants to resume an open Mission. Sizes the request and runs only the process it needs.
---

# Start

The Theoretical ends in a chosen approach and criteria for "solved"; the Practical answers each criterion with evidence. Avoid both extremes: Activism, action without reflection, teaches nothing; Verbalism, reflection without action, changes nothing. Depart from these steps only when that helps the user's problem, and say so; the floor in section 1 and the human sign-off allow no exception.

Talk to the user, and write what they approve, in their language, level names included. In Portuguese: Patrulha, Missão, Campanha, and Visto for the sign-off.

## 1. Pick the level

If the message resumes a Mission or a Campaign, or brings the result of a check that a Mission left pending, go to section 3. Otherwise judge from the request itself, and begin by telling the user the level and the reason in one line, before you search or read anything. If the code later shows another level, say so and switch.

| Level | When |
|---|---|
| Patrol | A question, or a small change that is easy to undo |
| Mission | One delivery that needs decisions or a plan before the code |
| Campaign | A broad request holding several deliveries that are useful on their own |

Start from the lowest level and go up only for a reason you can name. In doubt, stay low: moving up later is cheap, unneeded process is not. The one floor: a change that touches money, authentication, personal data or a migration is at least a Mission, whatever its size, because a small mistake there is costly and hard to undo.

## 2. Patrol

Ask at most one question, and only if the answer changes what you do. Create no pipeline file and call no reviewer.

- **Question or diagnosis**: answer with the evidence, change nothing, and offer the fix.
- **Change**: make it, prove it with the smallest check that would fail if it were wrong, and answer with what you saw.

## 3. Missions that already exist

Before a new Mission or Campaign, or to go on with one:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/mission.mjs" list --all
```

Each line has the state, the branch or `working tree`, the path and the title. That copy is the current one; if its branch is not checked out, read it with `git show <branch>:<path>`. If the script cannot run, read the frontmatter of `docs/ultramarine/missions/*.md`.

- **Result of a pending check** (`partial`): invoke `ultramarine:finish`, which records it.
- **Unfinished delivery**: a closed Mission marked `uncommitted`, or marked `not pushed` when its `authorizes` includes push. Say so, invoke `ultramarine:finish` for what is missing, then go on with the request.
- **Open Mission** (`draft`, `approved`, `executing`, `stopped`): tell the user its title and state, offer to resume it, and wait for the choice. Two half-finished Missions are worse than one.

To resume:

- `draft`: `ultramarine:define` if the criteria are incomplete, otherwise `ultramarine:plan`
- `approved` or `executing`: `ultramarine:execute`, even if every criterion has a result. It redoes nothing that is done, and hands over to `ultramarine:finish`
- `stopped`: `ultramarine:finish` if the Log says that a named person accepted the blocker. Otherwise say why it stopped. The way on is `ultramarine:plan` and a new sign-off or, if a blocker remained after the review, `ultramarine:execute`, which records that a named person accepts it as it is

If the newest Mission is `done` or `partial` and no Log says whether defects were found after that delivery, ask it once, in the first message of the new Mission that already asks something, in whatever phase and outside its limit of questions. It is not a reason to stop. Record the answer in the Log of that older Mission or, if its file is on another branch, in the Log of the new one.

## 4. Mission

Be on the project's default branch first, because the new Mission branch will start there. Stay where you are only if the request builds on work not merged yet, or if uncommitted changes block the switch; say which.

Invoke these skills in order with the Skill tool. Go from one to the next on your own, stopping only where a phase needs a person's answer.

1. `ultramarine:recon`: where the work happens
2. `ultramarine:define`: what solved means
3. `ultramarine:plan`: how, ending in the human sign-off
4. `ultramarine:execute`: the change, with evidence
5. `ultramarine:finish`: delivery and lessons

Code changes only in `execute`, after the sign-off.

## 5. Campaign

A Campaign only divides the work; it writes no code.

1. If the repository already has code, invoke `ultramarine:recon`.
2. Show a first list of Missions along with the questions that could change it: up to 5 per round, up to 3 rounds, each with options and a recommendation. Then wait. Stop asking as soon as the division is clear.
3. Write `docs/ultramarine/campaigns/<YYYY-MM-DD>-<slug>.md`: the goal, what is out of scope, remaining assumptions, and a table `| Mission | Depends on | State |`. Each Mission must fit one cycle of the five phases and be useful when delivered alone.
4. Ask for approval and, once, for the name of who approves. A plain yes approves the list. Record the approval in the index with the date and the name, or that the name was not given, and stop there.

Each Mission then runs by itself through section 4, with its own file and its own sign-off. When the user returns to a Campaign, update the states from the list in section 3 and suggest the next Mission whose dependencies are done. If a dependency is `partial`, say what is pending in it and ask whether to go on anyway.
