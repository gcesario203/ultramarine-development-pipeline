# Clientes
Cadastro de clientes da loja. Testes: `npm test`. Para subir: `npm start`.

- `/customers`: tela de clientes
- `GET /api/customers`: clientes em JSON
- `npm run mailing`: todo dia 1º, grava em `mailing.csv` a lista de quem recebe o informativo do mês

Código:

- `src/app.mjs`: rotas
- `src/customers.mjs`: consulta aos clientes
- `src/screen.mjs`: HTML da tela
- `src/mailing.mjs`: lista do informativo
