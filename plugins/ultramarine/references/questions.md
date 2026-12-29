# Questions to the user

For every skill that asks the user something. Outside a Mission (a Patrol, a Campaign, a design asked for on its own), follow only *How to ask*. *For a Mission* holds the rest: its plan, its rounds and its Mission file.

## How to ask

Send the questions in one message, numbered, at most 5; related ones that one answer settles share a number. Each says in a few words why it matters and what you will do without an answer. After them, say what stays open and what you will assume. Outside a Mission, wait for the answer; inside one, the phase says when.

- **Business choice or fact**: first ask openly what the user knows or wants, in their words, so that nothing they know hides behind your option. Then, for a choice only, what you recommend if they do not know, and why, and the other options you see. A fact gets no value; a number, duration or limit that the user can tell is a fact, even when it is a business rule.
- **Technical choice**, only where a skill makes it the user's: the options, and the one you recommend and why.

Say what "yes" does: it settles a technical choice; for a business choice it only lets you go on with your recommendation, which stays unconfirmed; it answers no fact, and "I do not know" does.

A recommendation is the option you would defend in front of the people the result reaches and the user who answers for it, and its reason names what they gain or avoid. That a contract, a spec or the request is silent, or does not forbid it, is never the reason. If the best option costs more to build, recommend it still and say the cost. An answer that settles one rule does not turn over a recommendation about another, unless it makes that one wrong: then change it and say so.

A correction keeps what was asked before it. When closing a gap would cost something the user asked for, recommend what keeps both in every case the project's documents and code allow; leave open only the rare case, and say what would have to happen for it and the harm it would do. Never give up the ordinary case for one that someone would have to build on purpose, nor narrow a format the project says is free. What only another system or team can close is told, and built only if the user asks; inside a Mission, as *What cannot be done here* says. A hole through which someone reaches data, money or actions that are not theirs, or a gap that in ordinary use leaves money wrong or loses data, is no rare case: recommend closing it, in the way that costs the least of what was asked. For a hole through which someone reaches what is not theirs, a way that stops what people or another system use today, or breaks a written contract they follow, is recommended only when no other way closes it; that also counts one outside this project that cannot be checked from here, such as what decides who reaches the address. Recommend that other way then, leave what is in use as it is, and say who must do it, how to check it, and what anyone can do until then: all three with the recommendation, under Assumptions and again in the delivery. This rules what you recommend: if the user still chooses to close the rest, build it.

A recommendation never drops information the user may need: do not offer a default that throws away or loses information, such as a value shown rounded or truncated when it could be shown as given.

### Assumptions

Before acting, list the assumptions about the user's business that the work rests on, one line each, so the user can correct them. Only what the user can correct: leave out what is technical. A bare "yes" confirms none of them.

## For a Mission

### What is a question

What the request, the code and the project's documents do not settle, in this order:

1. **Business rules and limits** that nobody stated. A detailed request can hide one too.
2. **Facts that only the user knows or can find out**, and would change the design or the result: a value, a name, what happened that led to the request, the expected use, who else reads or writes the data, what another team owns, what was already promised, published, sent or agreed outside the repository about something that others see or use.
3. **Who else the change touches**, and what they should see.

Do not recite this list: keep only what would change the result.

A choice that nobody stated is a business choice, the user's to make, if the signer could fairly say later that the result is not what they approved. Otherwise it is an assumption, with one of the sources below.

Three things are never questions: a technical choice, which becomes a `Technical decision:` line of the Mission file when it has a real alternative; one, other than a business rule or a fact, that the user would probably answer with "you choose": it goes to **Still open** if it has no source; and a gap that the change opens and that can be closed in the code it touches or beside it: the plan closes it, keeping what was asked, as *A correction* above says.

### Ask in proportion

If the request is small and clear and every open point has a safe default, send no questions: write the plan, and one answer at the sign-off settles everything, with those choices named at the top of its request.

A default is safe if, when wrong, it costs little, is easily undone, and nobody loses money, access, data or a promise made to them. That a business rule or limit does not exist is never a safe default.

In a larger request, or when a value, rule or fact has no safe default, or another answer would change the plan by more than a line or two, ask before the plan.

### The message

Ask as *How to ask* says, in the order above. For example:

> 1. Who needs to export the report, and what should I know about them? It has names of customers. If you do not know, I recommend only finance, so that customers' names reach only who needs them; the other way is any logged-in user. "Yes" goes on with mine, unconfirmed.
> 2. Which number identifies the company in the accounting system? Their import refuses a file without it. Without an answer, the field stays empty. "Yes" does not answer this one; "I do not know" does.
>
> **Still open**: whether the file includes inactive customers. If nobody settles it, only active ones.
>
> **Assumptions**
> - The button goes beside the search, as on other screens (`docs/screens.md`)

After the questions, without numbers:

- **Still open**: what did not fit in the 5, what the user would answer with "you choose", and any other line about people without a source. A business rule or a fact comes here only when there is no room. One line for each, with what you will do if nobody settles it.
- **Assumptions**: short lines about the user's business, each ending with its source in parentheses: the request, or a file or document of the project. A line about what people get, are told, may do or must do needs one of these sources, and the source must say it, not just be silent. Without one, it is a question or, with no room, **Still open**. A technical choice is never one of these lines: with a real alternative it becomes a `Technical decision:` line of the Mission file, not a line of this list.

Say that the user may also answer "follow your defaults". Then wait. If the user is not there, stop at the questions.

### What the answer can approve

The answer approves answers and recommendations, never the plan, which does not exist yet. That holds for whatever comes with it: "I approve the plan", "go ahead", a name, a mode. Do not record it as the sign-off. Write the plan, show it and let `ultramarine:plan` ask.

### Rounds

A Mission has at most 2 rounds, wherever they are sent: one from `ultramarine:intermission` leaves one to `ultramarine:define`. Confirming the map, with its questions about the terrain, is not a round; questions about the change sent with it are. A second round is only for what did not fit in the first and what the answers opened.

Whoever writes the Mission file after a round adds a line for each round at the end of its Log: `- <YYYY-MM-DD> questions: round 1`.

### How it enters the Mission file

- **Business choice answered** with what the user knows or wants, and **technical choice answered**, also by "yes" or "follow your defaults": settled. The criteria carry it, and Assumptions says which ones took your default.
- **Business choice answered only by "yes" or "follow your defaults"**: `Decision: (yes only)` under Assumptions, with your recommendation, which the user did not confirm. It stays open until the sign-off, whose request names it at the top.
- **Business choice skipped** while others were answered, or left in **Still open**: `Decision:` under Assumptions, with the answer you recommend and what changes if it is another.
- **Fact answered with "I do not know"**: settled as unknown. Assumptions has what is assumed and what changes if it is wrong. If the result depends on it, build with that value, as the line on `(ask again)` says.
- **Fact not answered**, when the next line does not apply, even after a "yes" or "follow your defaults", or left in **Still open**: `Unanswered:` under Assumptions, with what is assumed and what changes if it is wrong. Never write it as settled.
- **Fact still missing that the result depends on**, not answered, answered only in part or never asked, without which the result is wrong or does not work in ordinary use: `Unanswered: (ask again)` under Assumptions. Every sign-off request asks for exactly what is missing, which is not a round, until the user answers, "I do not know" included, or signs without answering: then the marker stays, and it is not asked again. The request says the value you will use otherwise, which respects what they did answer, and what goes wrong if it is another. Build with that value: never leave it for someone to set before the first use. The delivery says it again.
  - Only a secret, or a value that points to a real account, person, e-mail or web address and that nothing you read gives, gets no value; being unsure of any other value is not this case. Say then what will not work until it is set, keep the rest working, and never ask for the secret itself.
- **Never asked**, because it had a safe default in a small request or was discovered only after the questions: `Decision: (new)` for a business choice, `Unanswered: (new)` for a fact the result does not depend on, under Assumptions.

### What the Mission will not do

Every sign-off request, also in a small Mission, says in the words of who uses the result what they could expect and will not get: each item the file puts out of scope; what is read or decided only once and needs a restart or a manual step to change; what happens and leaves no record; and who or what is turned away: name each field, file or value that does it when missing or wrong, and what then happens to who depends on it. One line each, with its effect (names with the same effect may share one), as plain as in the file: never softened, reduced to a technical term or left only in the file. Each is also in the file: under *Out of scope*, or under Assumptions where the Mission leaves that section empty. One that nobody was asked about and that would change the result is a `Decision: (new)`, shown at the top. When the user corrects one for a reason that would hold for others, the next request names those others and asks whether they change too. Leave out what the request itself excluded and what nobody would expect.

### Dividing a large Mission

With more than 8 tasks or more than 15 criteria, also when it grew after a first request, the sign-off request offers, once, to divide the Mission: which criteria and tasks each part takes, which depends on which, and the cost: more sign-offs, PRs and reviews. Each part must be useful when delivered alone; if they only work together, say so and recommend keeping it whole. Before that request, write under Assumptions that the division was offered: a Mission with that line is not offered it again. The name alone signs it whole, in the mode recommended for the whole. If the user divides it, the first part stays in this file; each other part goes to its own draft Mission file, with its criteria, tasks and decisions and, under Assumptions, the part it depends on, and is named under *Out of scope* here. The parts are Missions, not a Campaign: write no index. Then ask for the sign-off of the first again, with the mode that fits that part.

### What cannot be done here

What no work in this project can do, whatever it costs, is explained once, with the reason, what stays uncovered and who could cover it, and written under Assumptions; each later sign-off request names it in one line. If a part built here would help another system cover it, offer that part in the same explanation, with its cost, and build it only if the user picks it. The criterion promises only what can be done, `authorizes:` names it, and the delivery says it again. The answer may be:

- **Asked for again**, also as "approved, as long as it does that": the plan does not change for it: add no part for it, read no new rule into the words. Ask one question, once: go on without it, with the part you offered, if any, or stop?
- **Another change in the same answer**: it follows *A change* of `ultramarine:plan`.
- **Approved with the name**, after that question: it signs the plan, even if it asks for it again, unless it also changes something else.
- **Approval that depends on it**, or a refusal to go on without it, after that question: no approval: set the Mission `stopped`, with the reason in the Log.
- **Only asked for again**, after that question: do not ask it again: say that the work waits for the name or for a stop, and wait.
