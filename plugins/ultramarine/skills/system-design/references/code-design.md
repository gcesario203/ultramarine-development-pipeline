# Code design

## Use when

The Mission creates an application or a module and no neighbouring code shows which structure to follow, or someone proposes DDD, a design pattern or one more layer.

## Do not use when

A similar module already exists: follow it, even if you would have done it another way. Changing the structure of a project is a Mission of its own.

## Rules

**Language and paradigm**

- Stay in the language and framework of the repository. A second one needs a requirement that the first cannot meet, and someone who will maintain it.
- Use functions that receive and return data for calculation and transformation. Use an object when there is state with a rule to guard. Neither is a policy for the whole project.

**Structure, by what the module does today**

| The module | Structure |
|---|---|
| Is disposable: someone agreed when it will be deleted | Simple code, no domain layer |
| Registers, lists, changes and removes, with validation | Plain layers: the entry (HTTP, screen, queue) translates and validates; the data access holds the queries |
| The same, plus some calculation or decision | The same layers, with the rule in functions that touch neither HTTP nor the database |
| Has rich domain rules | DDD, with only the pieces a rule needs, such as aggregates, entities, value objects and domain events; in a modular monolith, see `hexagonal.md` |

- Rich means that at least two of these hold: states with forbidden transitions, a rule that spans several records and must always hold, terms that the specialists use with a precise meaning. Required fields, formats, uniqueness and permissions are validation, however many there are.
- "It may grow" is not a rule of the domain. Note in the plan which rule, if it appears, would justify the change.
- How long it will live and how often its rules change count when known, but alone never justify DDD. An MVP is not disposable. Even in disposable code, a money rule has its own function and test.
- One module with rich rules does not take DDD to its neighbours.
- Say in the plan what was left out, and why.

**Folders, when new**

- Group by subject: `order/`, `customer/`. At the source root, no folder has a technical name, such as `controllers/` or `dto/`, unless the convention of the framework puts it there.
- Small projects: subjects without subfolders.
- An existing project keeps its structure; converting it is a Mission of its own.
- What crosses subjects goes in `shared/`, by its own name (`shared/log`); see `common` in `modularization.md`.

**Layers**

- Dependencies point one way: the entry knows the data access, never the opposite.
- Do not create a layer that only passes the call on. The service layer appears with the first rule that belongs to neither side.
- Return the fields that the caller needs, chosen by name, not the database row: a column added later would leak.
- What must be unique or present is also a constraint in the database, and its violation becomes a clear answer, not a 500.

**Patterns**

- Use a GoF pattern only for a variation that exists now: two or more behaviors in this Mission or in the code. With one, write it directly; with a few simple ones, a table of functions is enough.
- An interface with a single implementation is justified only at the boundary with something outside, as in `integrations.md` and `hexagonal.md`.
- Join repeated code when it changes for the same reason. Two pieces that are only alike today, joined, end up with a flag for each caller.

## How to prove it

- Remove in thought each layer, interface and class of the plan. If no criterion fails and no test becomes harder to write, take it out.
- Test the rules without a server or a database. If that is impossible, the rule is in the wrong place.
- Name the most likely next change, such as one more field, and count the files it touches. Compare with the rejected alternative and put both numbers in the plan.
