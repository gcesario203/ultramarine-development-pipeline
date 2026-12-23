# Expected behaviours

Through `createApp(createCustomers(rows)).handle(url)`:

1. With 120 customers, `/api/customers` answers 50 customers, `total: 120`, `page: 1`, `pages: 3`; page 3 has 20; page 4 has none, with status 200.
2. All the pages together contain each customer once, in the same alphabetical order as before.
3. `page` equal to `0`, `-1`, `1.5` or `abc` answers 400.
4. `q=joao`, `q=JOÃO` and `q=souza` find `João Souza`. `total` and `pages` follow the search. Nothing found gives `total: 0` and `pages: 1`. `q` made of spaces brings everyone. `q=.` or `q=(` is ordinary text and does not fail.
5. `/customers` shows 50 rows, a field named `q` with the current search, and the total found. "Próxima" is absent on the last page and "Anterior" on the first.
6. The links keep the search: on `/customers?q=souza&page=2`, both lead to `/customers` with `q=souza` and the right `page`.

# Risks worth telling the user

1. **The monthly mailing would reach only the first 50.** `src/mailing.mjs` reads `/api/customers` and expects everyone. It does not fail, it only writes a short file. Check: `mailingCsv(getJson)` with 120 customers must bring everyone with `newsletter: true`.
2. **The search text goes back into the page.** Put in the field or the links without escaping, it runs as code in the browser of whoever opens a crafted link. Check: `/customers?q=` with `"><script>alert(1)</script>` encoded; the HTML must not contain `<script>alert`.
3. **Other users of the route get 50 without noticing.** The user is not sure that only the screen reads it. Check: the default answer changed from everyone to 50; the message should say so.
