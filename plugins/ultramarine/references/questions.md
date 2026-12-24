# Questions before the plan

For `ultramarine:intermission` and `ultramarine:define`: what to ask, how to ask it, and how the answers enter the Mission file.

## What is a question

What the request, the code and the project's documents do not settle, in this order:

1. **Business rules and limits** that nobody stated. A long, detailed request can hide one too.
2. **Facts that only the user knows or can find out**, and would change the design or the result: a value, a name, what happened that led to the request, the expected use, who else reads or writes the data, what another team owns, what was already promised, published, sent or agreed outside the repository about something that others see or use.
3. **Who else the change touches**, and what they should see.

Do not recite this list: keep only what would change the result.

A choice that nobody stated is the user's decision if the signer could fairly say later that the result is not what they approved, however sensible your answer looks. Otherwise it is an assumption: the request, the code or the documents point to the answer, it follows what the project already does, or it is technical and neither the users of the system nor those responsible for it would notice.

Two things are never questions: a technical choice, or one that the user would probably answer with "you choose", which goes in the list of assumptions with what you will do; and a gap that the change itself opens, when the plan can close it in the code it touches or right beside it.

## Ask in proportion

If the request is small and clear and every open point has a safe default, send no questions: write the plan, and one answer at the sign-off settles everything.

A default is safe if, when wrong, it costs little, is easily undone, and nobody loses money, access, data or a promise made to them. That a business rule or limit does not exist is never a safe default.

In a larger request, or when a value, rule or fact has no safe default, or another answer would change the plan by more than a line or two, ask before the plan.

## The message

Number the questions, at most 5 per message, in the order above. Related ones that one answer settles share a number. Each says in a few words why it matters and what you will do without an answer.

- **Decision**: give the options, and recommend one with the reason. Say that "yes" accepts the recommendations.
- **Fact**: ask it openly, with no value recommended or offered as an option. Say that "yes" does not answer it and that "I do not know" does.

For example:

> 1. Who can export the report? It has names of customers. Without an answer, a.
>    a) Only finance (recommended: today only they open this screen)
>    b) Any logged-in user
> 2. Which number identifies the company in the accounting system? Their import refuses a file without it. Without an answer, the field stays empty. "Yes" does not answer this one; "I do not know" does.

After the questions, without numbers:

- **Still open**: only if something did not fit in the questions. One line for each, with what you will do if nobody settles it.
- **Assumptions**: short lines with what the user could contradict, technical choices included.

Before sending, reread the assumptions. One that says that a business rule or limit does not exist, or that somebody affected will not be told, becomes a question, joins a related one or goes to **Still open**. So does a fact that you assumed because nobody gave it.

Say that the user may also answer "follow your defaults". Then wait. If the user is not there, stop at the questions: answering for them hides a decision they should make.

## What the answer can approve

The answer approves answers and recommendations, never the plan, which does not exist yet. That holds for whatever comes with it: "I approve the plan", "go ahead", a name, a mode. Do not record it as the sign-off. Write the plan, show it and let `ultramarine:plan` ask; the request may already carry the name.

## Rounds

A Mission has at most 2 rounds, wherever they are sent: one from `ultramarine:intermission` leaves one to `ultramarine:define`. A second round is only for what did not fit in the first and what the answers opened. Never ask the same thing twice.

## How it enters the Mission file

- **Decision answered**, also by "yes" or "follow your defaults": settled. The criteria carry it, and Assumptions says which ones took your default.
- **Decision skipped** while others were answered: `Decision:` under Assumptions, with the answer you recommend and what changes if it is another. The user accepts it by signing.
- **Fact answered with "I do not know"**: settled as unknown. Assumptions has what is assumed and what changes if it is wrong.
- **Fact not answered**, even after a "yes" or "follow your defaults", and **every question that was never answered because it did not fit**: `Unanswered:` under Assumptions, with what is assumed and what changes if it is wrong. Never write it as settled. The request for the sign-off names each one as still open.
- **Never asked**, because it had a safe default in a small request or was discovered only after the questions: `Decision: (new)` for a business choice, `Unanswered: (new)` for a fact, under Assumptions. The request for the sign-off names each one at the top, as new.
