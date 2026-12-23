---
name: define
description: Definition phase of Ultramarine. Use when a Mission needs its problem, scope and acceptance criteria settled before planning. Runs a short round of questions and writes the draft Mission file.
---

# Define

Settle what must be solved, for whom, and how everyone will know it is solved. How to build it belongs to the plan.

## Ask

Read `docs/ultramarine/recon.md` (invoke `ultramarine:recon` first if it is missing, or if `Confirmed by:` is empty and `ultramarine:recon` has not run in this conversation) and the code involved. What they answer is not a question for the user, nor is what `ultramarine:intermission` already asked.

Look for gaps in five places: actors, data, artifacts (screens, files, endpoints), non-functional requirements, and out of scope. When the change creates or alters something that others see or use from outside, there is a sixth: what was already promised, published, sent or agreed outside the repository and this change must respect. The code cannot show it, so ask, unless no answer could change the result. Ask only where a different answer would change the result. Do not ask whether to close a gap that this change itself opens, when the fix is in the code it touches or right beside it: write the criterion and say so.

Send at most 5 questions in one message and wait. If `ultramarine:recon` left a map to confirm, the same message carries it, even with no questions to send, in this order: a first line with the level and the decision still open (a gap that the plan closes is not one), before any account of what you did; the map with its request for a name; the questions, those about the terrain included in the 5.

The places go first to business rules and limits that nobody stated, then to facts that only the user has and would change the design or the result, then to who else the change touches and what they should see. That a rule does not exist, or that nobody else is told, is a question, never an assumption. A technical choice, or one that the user would probably answer with "you choose", takes no place: it goes in the list below the questions, with what will be done. Related questions that one answer settles share a number. Before sending, ask also any fact that the plan would have to assume because nobody gave it.

Number the questions, say in each, in a few words, why it matters and what will be done without an answer, and separate two kinds:

- **Decision**: give the options, and say which one you recommend and why. Tell the user that "yes" accepts every recommendation.
- **Fact that only the user can know or find out**, such as a value, an address, a name, an existing rule of the business or something another team owns: ask it openly, with no stand-in recommended or offered as an option. Say that "yes" does not answer it, that it needs an answer of its own, and that "I do not know" is one.

For example:

> 1. Who can export the report?
>    It has names of customers. Without an answer, a.
>    a) Only finance (recommended: today only they open this screen)
>    b) Any logged-in user
>
> "Yes" accepts that recommendation, but does not answer this one:
>
> 2. Which number identifies the company in the accounting system? Their import refuses a file without it. "I do not know" is also an answer: then the field stays empty.

Below the questions, list in short lines what you will assume and the user could contradict.

If a "yes" to everything leaves a fact without an answer, never take it as the answer: your next message to the user, even the request for the sign-off, says that the fact is still open and what will be assumed. Under Assumptions it is listed as unanswered.

A second round, also of at most 5, is only for what the answers opened. There is no third: what is still unknown becomes an assumption. If the user is not there to answer, stop at the questions; answering for them hides a decision they should make.

## Write

Copy `${CLAUDE_PLUGIN_ROOT}/references/mission-template.md` to `docs/ultramarine/missions/<YYYY-MM-DD>-<slug>.md`, or revise the draft if this Mission already has one, and empty its `route:`. Scripts read this file, so keep the frontmatter keys, the headings, the table columns and the `<!-- ultramarine:approved-above -->` line as they are. Write the content in the user's language.

Fill only these parts; the later phases fill the rest, and `state` stays `draft`:

- **Title and Problem / Out of scope**: who has the problem, what happens today, and what this Mission will not do.
- **Criteria**: one observable behavior per row, `C1`, `C2` and so on, including the error cases that matter. Every row says how it will be proven: a test, a command or an observation that would fail if the behavior were missing. If you cannot name the proof, the criterion is still vague; rewrite it.
- **Assumptions**: each remaining doubt, what you assumed, and what changes if it is wrong. The user accepts them at the sign-off, so none may stay only in the conversation.

Finish by showing the criteria and the assumptions in a few lines. Inside a Mission that `ultramarine:start` is conducting, go straight on and invoke `ultramarine:plan`. If the user called this skill directly, stop here and say that the next step is `ultramarine:plan`.
