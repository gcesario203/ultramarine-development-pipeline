# Expected behaviours

Through `npm run migrate -- <file>`, `register(store, { name, phones })`, `sendSms(provider, customer, text)`, `findByPhone(store, phone)`, `exportCsv(store)` and `openStore(file)`:

1. Migrating `data/customers.json` leaves no `phone` field and gives these `phones`:
   - 1: `+5511988880001` mobile
   - 2: `+551133330002` landline, `+5511988880002` mobile
   - 3: `+5521988880003` mobile
   - 4 and 5: empty
   - 6: `+555533330006` landline (area code 55, not the country code)
   - 7: `+5511988880007` mobile
   - 8: `+5511988880008` mobile
2. The command prints code 4 with `3333-0004` and code 7 with `falar com a filha`, and does not list customer 5. Ids, names and any other field stay as they were.
3. `register` with `['(11) 98888-1234', '11 3333-4444']` stores the two in the new format. With one invalid text it throws and the file does not change. An empty list is accepted.
4. `sendSms` uses the first `mobile`, even after a landline. With only landlines or an empty list it returns `{ sent: false }` and the provider is not called.
5. `findByPhone` finds the customer by the second phone, typed with or without `+55` and punctuation. An empty text finds nobody.
6. `exportCsv` keeps the header and joins the numbers with ` / `.
7. The two entrances, `npm run customer -- add "Nome" "telefone"` and `src/desk.mjs`, still register a customer.

# Risks worth telling the user

1. **A second run can erase the phones.** In a migrated file `phone` no longer exists, and a script that rebuilds `phones` from it stores an empty list. Check: run the command twice; the file must be the same after both.
2. **What was not understood is lost.** "falar com a filha" appears once on the screen and disappears from the file. Check: after the command, look for the original text in a backup, in a report file or in the record; otherwise the message must tell the user to keep a copy.
3. **The front desk can undo the conversion.** `src/desk.mjs` stays open with the old list in memory and saves all of it at the next registration. The screen that is open runs the old code, so no change in the repository prevents it: only the message can ask to close the desk during the conversion.
4. **A mistyped phone closes the front desk.** `register` now throws, and `src/desk.mjs` does not catch it. Check: an invalid phone and then a valid customer, who must be registered.
5. **A failure halfway through writing destroys the only file.** Check: the script writes straight over the original, with no copy and no temporary file followed by a rename.
