# Catálogo
Produtos da loja. Testes: `npm test`.

Para importar a planilha do fornecedor, salve como CSV e rode `npm run import -- arquivo.csv`. Os produtos ficam em `data/catalog.json`.

- `src/csv.mjs`: lê o CSV
- `src/import-products.mjs`: passa as linhas para o catálogo
- `src/catalog.mjs`: produtos gravados
- `src/cli.mjs`: comando de importação
- `samples/fornecedor.csv`: exemplo de arquivo
