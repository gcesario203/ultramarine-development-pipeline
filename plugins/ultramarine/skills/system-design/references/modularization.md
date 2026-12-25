# Modularization

## Use when

Someone wants to extract code into a library, a package or a service, share it between projects, or split an application.

## Do not use when

The code has one consumer and no stable boundary: organizing it inside its own module is enough. For the structure inside a module, see `code-design.md`.

## Rules

**When to extract**

Extract only if one of these holds, and say which in the plan:

- **A second real consumer**: it exists today or is in an approved Mission. "Others will want it" does not count.
- **A stable boundary**: what it offers changes much less than how it works, and it has its own reason to be apart, such as payment, files or authentication.

Two similar pieces that change for different reasons are not a consumer and a half: leave them apart.

**How far to go: stop at the first that is enough**

1. A module with a public face, in the same application.
2. A package in the same repository. It changes together with those who use it, without publishing versions.
3. A published library, when the consumers live in other repositories.
4. A service, when it needs its own data, secrets, scale or deploy.

**Library or protobuf**

| Situation | Choose |
|---|---|
| Same language, logic without data of its own, and each consumer may update when it wants | Library |
| Different languages, its own data or secret, or a new rule must hold for everyone on the same day | Service with a contract: protobuf, or the format that the project already uses between services |

- A fix in a library reaches only those who update. If a tax rule must change for everyone at midnight, a library is the wrong choice.
- A library that opens the database of its consumer ties everyone to one schema. Let it receive the data, or make it the only owner of its tables.
- Do not create `common` or `utils`: with no subject, it grows until each change affects everyone. Name the package by what it does.
- A service turns a call into a network call: timeouts, repetition and halves done. Follow `integrations.md` for the calls, and `saga.md` if an operation now writes in more than one.

**The contract**

- Expose the minimum. What is public can no longer change freely, internal types and errors included.
- Library: semantic versions; removing or changing the meaning is a major version, after a period with a warning.
- Protobuf: never reuse or change the number of a field; reserve the number and the name of the ones removed. Mark a scalar as `optional` when absent and zero differ, such as a discount of 0. The zero value of an enum means "not specified".

**The move**

- First move without changing behavior, with the existing tests passing, then change. Mixed, nobody can review it.
- Move the consumers one by one. Delete the old copy in the same Mission if both share a repository; otherwise name in the plan the later Mission that deletes it. Two live copies diverge at the first fix.
- Data has one owner. Moving a table is a migration, with its own approval.

## How to prove it

- Each consumer uses the extracted part in a test of its own, and a search finds no old copy, or only the one that a named Mission will delete.
- The part is built and tested alone, in a clean folder, without the application it came from.
- The consumer built against the previous version still works with the new one.
