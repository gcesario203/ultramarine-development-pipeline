# Guides

Read a Guide only when its trigger matches the Mission. Most simple Missions match none.

| trigger | file |
|---|---|
| The code calls, or is called by, a system this project does not control: HTTP API, SDK, webhook, third-party queue, file exchange | integrations.md |
| The same operation can arrive twice, or two at once can dispute one record: payment, stock, coupon, booking, balance, queue consumer, webhook, double click | idempotency-and-locks.md |
| The proof is hard to choose: how money is calculated or moved, who may access what, a rule that only a real transaction or lock can prove, a change to the behavior of existing code that has no tests, a flaky test, or a numeric load requirement. Not for a plain register, or new code that only reads, stores or formats values | testing.md |
| A new application or module with no similar one in the project to follow, its folders included, or a proposal of DDD, a design pattern or one more layer | code-design.md |
| A project that is a modular monolith in DDD gets a new or reshaped domain module that needs a database, a queue or another system. Not for a plain register | hexagonal.md |
| One operation changes data in two or more other services or databases that share no transaction | saga.md |
| A change in this database must also be announced by a message to a broker or another service, without losing it | outbox.md |
| Extracting code into a library, a package or a service, sharing it between projects, or splitting an application | modularization.md |
| Starting a repository, or deciding how it branches, versions or releases, a fix for an old version included. Not for the branch and PR of the Mission itself | git-flow.md |
| Someone asks for TDD, BDD or SDD (contract first), the business will validate the acceptance scenarios, or two parts built separately must agree on a contract first | development-driver.md |
| A criterion asks for logs, metrics, tracing, a health check or an alert, or a problem in production could not be explained | observability.md |
| The Mission would add a package that the project does not have, swap one for another, or write something general that packages already do, such as a connector or a parser. Not for packages already in the project, nor for updating them | dependencies.md |
| A read is slow or overloads the database, by a number or a complaint, or someone proposes a cache, a read replica or CQRS, or a design has a number that a read must meet. Not for a new list or report without such a problem | expensive-reads.md |
