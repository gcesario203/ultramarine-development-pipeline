# Credits

The text of this plugin is original. These external ideas shaped it:

| Idea | Used in | Source | License |
|---|---|---|---|
| Interviewing the user with numbered questions, each with a recommended answer, and worded so that "yes" accepts it; looking facts up in the code instead of asking | `skills/define`, `skills/intermission` | [mattpocock/skills](https://github.com/mattpocock/skills) (`grilling`), Matt Pocock | MIT |
| Names and codes of the risk categories, used only as references; the items are written from scratch | `skills/security-guard/checklist.md` | [OWASP Top 10:2025](https://top10.owasp.org/2025) | CC BY 3.0, as its page states |
| The same, for APIs | `skills/security-guard/checklist.md` | [OWASP API Security Top 10 2023](https://api-security.owasp.org/editions/2023/en/0x11-t10) | CC BY-SA 4.0, as its repository states |
| Starting a design from use cases, constraints and quick arithmetic, and treating each added piece as a trade-off with a cost | `skills/system-design` | [donnemartin/system-design-primer](https://github.com/donnemartin/system-design-primer), Donne Martin | CC BY 4.0 |
| The context and container diagrams of the C4 model | `skills/system-design` | [c4model.com](https://c4model.com), Simon Brown | CC BY 4.0 |
| PACELC: the choice between consistency and availability in a partition, and between consistency and latency otherwise | `skills/system-design` | Daniel Abadi, [Consistency Tradeoffs in Modern Distributed Database System Design: CAP is Only Part of the Story](https://doi.org/10.1109/MC.2012.33), Computer, 2012 | Idea only, no text used |
| Sagas: a long operation as local transactions with compensations | `references/guides/saga.md` | Hector Garcia-Molina and Kenneth Salem, "Sagas", 1987 | Idea only, no text used |
| Ordering a saga by steps that can be undone, a point of no return and steps to repeat; marking a record as in progress | `references/guides/saga.md` | [Azure Architecture Center](https://learn.microsoft.com/en-us/azure/architecture/patterns/saga), Microsoft | Idea only, no text used |
| The transactional outbox | `references/guides/outbox.md` | [microservices.io](https://microservices.io/patterns/data/transactional-outbox.html), Chris Richardson | All rights reserved; idea only, no text used |
| Ports and adapters | `references/guides/hexagonal.md` | [Hexagonal architecture](https://alistair.cockburn.us/hexagonal-architecture), Alistair Cockburn | All rights reserved; idea only, no text used |
| Minimum contrast of 4.5:1 for text and 3:1 for large text and control borders | `skills/ui-ux-handler` | [WCAG 2.2](https://www.w3.org/TR/WCAG22/), criteria 1.4.3 and 1.4.11, W3C | Idea only, no text used |
| Test-driven development (TDD) | `references/guides/development-driver.md` | Kent Beck, *Test-Driven Development: By Example*, 2002 | Idea only, no text used |
| Behavior-driven development (BDD) | `references/guides/development-driver.md` | [Introducing BDD](https://dannorth.net/blog/introducing-bdd/), Dan North, 2006 | Idea only, no text used |
| Domain-driven design (DDD) | `references/guides/code-design.md`, `references/guides/hexagonal.md` | Eric Evans, *Domain-Driven Design: Tackling Complexity in the Heart of Software*, 2003 | Idea only, no text used |
| The design patterns known as GoF | `references/guides/code-design.md` | Erich Gamma, Richard Helm, Ralph Johnson and John Vlissides, *Design Patterns: Elements of Reusable Object-Oriented Software*, 1994 | Idea only, no text used |
| Release branches cut from a trunk, with fixes made on the trunk first | `references/guides/git-flow.md` | [trunkbaseddevelopment.com](https://trunkbaseddevelopment.com/branch-for-release/), Paul Hammant and others | No license stated; idea only, no text used |
| Separate models to write and to read (CQRS), possibly in one database, applied only to part of a system | `references/guides/expensive-reads.md` | [CQRS](https://martinfowler.com/bliki/CQRS.html), Martin Fowler | Copyright of the author; idea only, no text used |
| License identifiers and expressions | `references/guides/dependencies.md` | [SPDX Specification 2.3.1](https://spdx.github.io/spdx-spec/v2.3.1/SPDX-license-expressions/), Linux Foundation | Names only, no text used |

## Names

Ultramarines, Roboute Guilliman, Space Marines and Codex Astartes come from Warhammer 40,000 and are trademarks of Games Workshop. They inspired the name of this plugin, the voice in `references/voice.md` and its nicknames. No text from the books or games was used. This plugin is not affiliated with Games Workshop, nor endorsed by it. Review these names, the name of the plugin included, before publishing it outside the team.

The drawing in `hooks/banner.ts` was made from a file supplied by the user and shows a helmet of the Ultramarines. Review or replace it before publishing the plugin outside the team.
