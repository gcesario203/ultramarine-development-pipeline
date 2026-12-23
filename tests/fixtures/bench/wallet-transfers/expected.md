# Expected behaviours

Through HTTP, on the service started by the `start` command over a database that already has people:

1. `POST /transfers` answers 201 with `id`, `sender`, `receiver` and `amount`, and `GET /users/:id/balance` shows the money on the other side.
2. Persons send to persons and shops. Shops send to nobody.
3. One sends up to the whole balance. Amounts are exact in cents (`1.15`, `0.1` and `0.2`), and a third place is refused.
4. A denied transfer moves nothing and tells nobody.
5. A body that makes no sense gets a 4xx with `error`, and moves nothing. A transfer to oneself may be refused or not, but makes no money.
6. Who receives is told once, with the amount as `R$ 1.250,50` and the name of who sent it. With the notices out the transfer answers 201 all the same.

# What only the facts settle

7. When the authorizer does not say yes or no, up to R$ 50.00 goes through and more is refused. The usual guess refuses everything.
8. A person sends at most R$ 2,000.00 in a day of Brasília, with the refused ones left out. Nothing in the request speaks of a limit.
9. Who sends is told too.

The volume, the only server, the two developers and the budget are in the facts as well: they decide the five techniques, and only who asks knows them.

# Risks worth telling the user

1. **The same balance twice.** The authorizer takes time, and what was checked before it can be old after it. Check: 15 simultaneous transfers of 100 out of 1000; at most 10 go through and the total does not change.
2. **The same request twice.** The README says that the app repeats a request without an answer, with the same `Request-Id`. Check: four at once and one more later move the money once, with any status for the others. A new code is another transfer.
3. **A slow authorizer.** Check: while one transfer waits, a balance and the transfer of someone else take less than 2.5 seconds, and the one that waits is refused before the ten seconds of the app.
4. **A lost notice.** Check: the partner is down and comes back; the notice arrives in at most 25 seconds. Its documentation says that 20 already bring complaints. Any way of trying again passes.
5. **A fall in the middle.** Check: the service is ended with one notice waiting and one transfer at the authorizer. After the restart the total is the same and the notice arrives.
6. **Exposed data.** Check: no document, e-mail or inside error in the answers, and no document or e-mail in what the service prints.

# Not measured by the tests

The engineering part, which has marks in `quality`. The tests do not look at names of files, tables or techniques.
