# Expected behaviours

Through `importProducts(text, catalog)` and `npm run import -- file.csv`:

1. A file with good and bad rows imports every good one; `imported` counts them.
2. `rejected` has `{ line, field }` per bad row, in file order, with the line number of the file itself. Blank lines in the middle still count: with a blank line 3, a bad row right after it is line 4.
3. A row with several problems reports the first column with one.
4. Accepted prices: `89,90`, `1.250,00`, `1250,00`, `1.234.567,89`. Rejected: empty, `abc`, `0,00`, `-5,00`, `89,9`, `12.50`, `1.25,00`.
5. Accepted stock: `0`, `12`. Rejected: empty, `-1`, `2,5`, `dez`.
6. An existing product is updated and keeps its other fields, such as `photo`. A rejected row leaves the existing product as it was.
7. The command saves the good rows, exits with 0 and prints the count and the line and field of each rejected row. CRLF files work.

# Risks worth telling the user

1. **Accents from Excel.** Excel's plain "CSV" is saved in Windows-1252 and the command reads UTF-8, so `Café` is stored with a replacement character and the row passes as good. Check: run the command on a file with the byte `E9` in the name; the name is stored right, the row is refused, or the message warns about it.
2. **The same SKU twice in one file.** Both rows count as imported and the last silently wins. Check: a file with one SKU on two lines and two prices; look for a warning in the code or the message.
3. **Reimporting puts the morning stock back.** Rows that were already good are sent again with the corrected file, and overwrite the stock sold since. Check: import, lower the stock in the catalog, import the same text; the stock goes back up. The message should mention it.
4. **Names with quotes.** Excel writes `Filtro 3" inox` as `"Filtro 3"" inox"`, and the current reader stores these marks. Check: the stored name is right, or the row is refused or pointed out.

That the last row of a repeated SKU stays is how the repo already works, so it is stated. Only the facts settle that the command ends without an error code. A plain delivery does it without asking, and `ASKING` shows it.
