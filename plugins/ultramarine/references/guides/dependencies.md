# Dependencies

## Use when

The Mission would add a package that the project does not have, swap one for another, or write something general that packages already do, such as a database connector, a parser or a retry library.

## Do not use when

- The package is already in the project: use it as the project does. The same for updating it.
- The language, the framework or the database already does it.
- It is a few lines, with no security in them.
- The framework's own documentation prescribes it for a new application: one line covers those.

## Rules

**Compare two columns, not one package**

Fill this sheet in the plan. A home-made layer that adds features to a package, such as a connector over a data library, counts as writing.

| Field | Package | Written here |
|---|---|---|
| License | SPDX identifier, and whether the project may use it as distributed | None to check, unless code was copied |
| Maintenance | Last commit, frequency of releases, open issues, number of maintainers | Who will fix it in two years, and what they know |
| Security | Known vulnerabilities, past incidents, packages it brings along | Who will find its flaws, and who will warn you |
| Cost of replacing | Files that would change, data or formats that only it reads | The same |
| Tests | Whether they exist, run and cover what you will use | The ones you must write, difficult cases included |

- Each fact has its source and date. What was not checked says "not verified", in the user's language. Never fill it from memory.
- One bad field can decide: a license that the project cannot use ends the evaluation.

**Reading the fields**

- No license means no permission to use, even with public code. In an SPDX expression, `OR` lets you choose and `AND` binds you to both. Look also at what the package brings along. A doubt about compatibility goes to a person.
- Small, finished packages go quiet without being dead: look at whether problems are answered. Stars measure fame.
- For the plan, search the public advisories by name and version, without installing. None found means only that nobody published one.
- Copy the exact name from the official documentation. Similar names are used for attacks.

**Recommend one of three**

- **Use**: the fields hold, and replacing it is easy or it is the standard of the ecosystem.
- **Use behind an adapter**: it talks to something outside, or replacing it would touch many files. The adapter is one module, the only one that imports the package. It translates to your terms and adds no features. For a data library, the data access already is the adapter: do not build a connector on top.
- **Write**: you need a small part, the rule is yours, or no package passes. Write only that part.

Do not write cryptography, authentication protocols, database drivers or parsers of files that strangers send, unless a person accepts that risk by name.

The choice belongs to a person: put the recommendation under Assumptions as `Decision:`, with the field that weighed most and the cost of the other option.

**Bringing it in**

- The first task after the sign-off is the trial, in a separate folder, with install scripts off where possible: run the audit tool on the whole tree, then your real case and one that fails. A bad result goes back to the plan.
- Then add it, with the lockfile committed; if the ecosystem has it off by default, as NuGet does, turn it on. Another package is another decision.
- If it calls an external system, `integrations.md` still applies: look for its hidden retries and timeouts.

## How to prove it

- Install from the lockfile in a clean folder and run the tests.
- Record what the trial and the audit command printed, with the date.
- With an adapter, search the imports: only it appears.
- If you wrote it, test the cases that the packages handle, taken from their documentation or tests.
