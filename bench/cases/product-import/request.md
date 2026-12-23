A importação de produtos para na primeira linha com erro e não entra nada. Quero que as linhas boas entrem e as ruins apareçam numa lista, para o pessoal corrigir na planilha.

O arquivo continua com `sku;nome;preco;estoque`. `importProducts(text, catalog)`, em `src/import-products.mjs`, passa a devolver `{ imported, rejected }`: `imported` é quantas linhas entraram e `rejected` é a lista das recusadas, cada uma `{ line, field }`, na ordem do arquivo. `line` é o número da linha no arquivo, contando o cabeçalho como linha 1, e `field` é o primeiro campo com problema, na ordem das colunas.

As regras de cada campo:

- `sku` e `nome` não podem ficar vazios;
- `preco` é em reais, com vírgula e duas casas, com ou sem ponto de milhar (`89,90`, `1.250,00`, `1250,00`), e maior que zero;
- `estoque` é um número inteiro, zero ou mais.

Produto que já existe é atualizado, como hoje. Linha em branco é ignorada. O comando `npm run import -- arquivo.csv` deve mostrar quantas entraram e, para cada recusada, a linha e o campo.
