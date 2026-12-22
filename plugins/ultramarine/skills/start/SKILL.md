---
name: start
description: Entry point of the Ultramarine pipeline. Use when the user asks for a change, a fix, a feature or a whole system through Ultramarine, or wants to resume an open Mission. Sizes the request and runs only the process it needs.
---

# Start

The Theoretical ends in a chosen approach and criteria for "solved"; the Practical answers each criterion with evidence. Avoid both extremes: Activism, action without reflection, teaches nothing; Verbalism, reflection without action, changes nothing. Depart from these steps only when that helps the user's problem, and say so; the floor in section 1 and the human sign-off allow no exception.

Talk to the user, and write what they approve, in their language, level names included. In Portuguese: Patrulha, Missão, Campanha, and Visto for the sign-off.

## 1. Pick the level

Judge from the request itself, and begin by telling the user the level and the reason in one line, before you search or read anything. They can then correct a wrong level before it costs them time. If the code later shows another level, say so and switch.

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

## 3. Before a new Mission or Campaign

List the open Missions, including those that exist only on their own branches:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/mission.mjs" list
```

Each line has the state, the branch or `working tree`, the path and the title. If it cannot run, read the frontmatter of `docs/ultramarine/missions/*.md`; open means `draft`, `approved`, `executing` or `stopped`. If there is one, tell the user its title and state, offer to resume it, and wait for the choice. Two half-finished Missions are worse than one.

To resume, continue from what the file on that branch shows:

- `draft`: `ultramarine:define` if the criteria are incomplete, otherwise `ultramarine:plan`
- `approved` or `executing`: `ultramarine:execute`, even if every criterion has a result. It redoes nothing that is done, and hands over to `ultramarine:finish`
- `stopped`: say why, from the Log. The way on is `ultramarine:plan` and a new sign-off. If the reason is a blocker that remained after the review, `ultramarine:execute` can instead record that a named person accepts it as it is

If the newest file in that folder is `done` or `partial` and its Log does not say whether defects were found after the delivery, ask that once. Put it in the first message of the new Mission that already asks something, in whatever phase, outside its limit of questions; it is not a reason to stop. Record the answer in the Log of that older Mission.

## 4. Mission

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

Each Mission then runs by itself through section 4, with its own file and its own sign-off. When the user returns to a Campaign, update the states from the Mission files and suggest the next Mission whose dependencies are done.
