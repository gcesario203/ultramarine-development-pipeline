# Hexagonal

## Use when

The project is a modular monolith organized by DDD, and the Mission creates or reshapes a domain module that needs a database, a queue or another system.

## Do not use when

- The module only registers and lists, even inside such a project: use plain layers, as in `code-design.md`.
- The Mission changes a rule in a module that already has another structure. Do not convert it along the way.

## Rules

**Shape of a module**

```
claims/
  index       public face: the only thing other modules import
  domain/     model, rules and the ports they need
  adapters/   HTTP, queue, database, e-mail, other systems
```

Keep the names that the project already uses.

- The domain imports nothing from the adapters, the framework or the ORM, and carries no persistence annotations. The adapter translates between the row and the model.
- A port is declared in the domain, in its terms, and speaks in its types: `claims.save(claim)`, not `query(sql)` or `insertRow(dto)`.
- Create a port only for what is outside the module: storage, another system, another module, and the clock when a rule depends on time. One per conversation, not one per table. Pure rules are called directly.
- The driving side needs no interface: the functions of the public face are the port, and the HTTP adapter calls them.

**No use-case layer**

- Do not add the use-case layer of Clean Architecture: no class per use case, no interactors, no pairs of input and output objects.
- An operation is a function on the public face: it loads through a port, asks the model to decide, and saves. If it starts to hold an `if` about the business, that `if` belongs to the model or to a domain service.

**Transactions**

- What must be saved together goes in one call to one port, such as `claims.save(claim, events)`, and the adapter opens the transaction. Two port calls in a row are two transactions, and a crash between them leaves half.
- An aggregate is what one rule must keep consistent. Load and save it whole, with a version against simultaneous changes. If loading it brings thousands of rows, the boundary is wrong. For lists and reports, query directly, without going through the model.

**Between modules**

- Call only the public face. Do not read, join or write tables of another module, even in the same database.
- Refer to a record of another module by its ID, and copy what must not change later, such as the price at the time of the sale.
- Modules in the same process and database need no broker, saga or outbox between them. If two must commit together, a port such as `inTransaction(fn)` supplies the transaction, which the caller passes through the public faces as something opaque. If that happens often, they are one module.

**Wiring**: build the adapters and hand them to the module in one place, at start-up. A container of dependencies is not required.

## How to prove it

- The tests of the domain run with adapters in memory, without a database or a network.
- The same tests of each port run against the adapter in memory and the real one. Otherwise the fake accepts what the database refuses.
- An automatic check fails when `domain/` imports from `adapters/` or a module imports the inside of another: a lint rule, or a short test that reads the imports. Break it on purpose once to see it fail.
