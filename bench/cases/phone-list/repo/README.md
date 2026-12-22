# Clientes
Cadastro de clientes de uma rede de óticas. Testes: `npm test`.

- `npm run customer -- add "Nome" "telefone"`: cadastra
- `npm run customer -- find "telefone"`: procura
- `npm run customer -- export`: mostra o CSV

O cadastro fica em `data/customers.json`. A tela do atendimento é `src/desk.mjs`, aberta durante o expediente.

- `src/store.mjs`: lê e grava o arquivo
- `src/register.mjs`, `src/search.mjs`, `src/export.mjs`, `src/sms.mjs`: cadastro, busca, planilha e aviso de óculos pronto
