---
name: define
description: Definition phase of Ultramarine. Use when a Mission needs its problem, scope and acceptance criteria settled before planning. Runs a short round of questions and writes the draft Mission file.
---

# Define

Settle what must be solved, for whom, and how everyone will know it is solved. How to build it belongs to the plan.

## Ask

Read `docs/ultramarine/recon.md` (write or refresh it first, as `${CLAUDE_PLUGIN_ROOT}/references/map.md` says, if it is missing, or if `Confirmed by:` is empty and the map was not handled in this conversation) and the code involved. What they answer is not a question for the user, nor is what `ultramarine:intermission` already asked.

Read `${CLAUDE_PLUGIN_ROOT}/references/questions.md` now, whole, unless you read it in this conversation. It says what counts as a question, how to ask it, how many rounds there are and how each answer enters the Mission file.

The message with the questions also shows the *Assumptions* of *How to ask*.

Look for gaps in five places: actors, data, artifacts (screens, files, endpoints), non-functional requirements, and out of scope.

If `ultramarine:intermission` left a map to confirm, the message with the questions carries it, even with no questions to send, in this order: a first line with the level and the decision still open (a gap that the plan closes is not one), before any account of what you did; the map with its request for a name; the questions, those about the terrain included in the 5.

Wait for the answer. This conversation and the Log of the draft, if any, tell how many rounds were used. After the last one ask nothing more: what is still open, or that you first see then, enters as `questions.md` says. If a "yes" to everything leaves a fact without an answer, your next message to the user says that it is still open and what will be assumed.

## Write

Copy `${CLAUDE_PLUGIN_ROOT}/references/mission-template.md` to `docs/ultramarine/missions/<YYYY-MM-DD>-<slug>.md`, or revise the draft if this Mission already has one, and empty its `route:`. Scripts read this file, so keep the frontmatter keys, the headings, the table columns and the `<!-- ultramarine:approved-above -->` line as they are. Write the content in the user's language.

Fill only these parts; the later phases fill the rest, and `state` stays `draft`:

- **Title and Problem / Out of scope**: who has the problem, what happens today, and what this Mission will not do. A small Mission (`ultramarine:plan`, *Size of the file*) leaves this section and the approach empty.
- **Criteria**: one observable behavior per row, `C1`, `C2` and so on, including the error cases that matter. Every row says how it will be proven: a test, a command or an observation that would fail if the behavior were missing. An observation names the steps a person follows and what they see; use it only where no test can prove the behavior. If you cannot name the proof, the criterion is still vague; rewrite it.
- **Assumptions**: each remaining doubt, recorded as `questions.md` says, with what you assumed and what changes if it is wrong. The user accepts them at the sign-off, so none may stay only in the conversation.
- **Log**: the rounds of questions, as `questions.md` says.

Finish by showing the criteria and the assumptions in a few lines. Inside a Mission that `ultramarine:start` is conducting, go straight on: do *Design and security in a Mission* of `ultramarine:intermission`, then invoke `ultramarine:plan`. If the user called this skill directly, stop here and say that the next step is `ultramarine:plan`.
