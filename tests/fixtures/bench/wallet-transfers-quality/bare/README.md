# Carteira
Serviço da carteira digital. Precisa só do Node 24, sem pacotes. Para subir: `npm start`, em http://localhost:3000. Testes: `npm test`.

- `GET /users/:id/balance`: saldo de uma pessoa ou loja, em reais: `{ "user": 1, "balance": 1250.5 }`
- `POST /transfers` com `{ "sender", "receiver", "amount" }`: transfere dinheiro. 201 quando dá certo

O aplicativo do celular é quem chama este serviço:

- Em todo `POST` ele manda o cabeçalho `Request-Id`, um código novo a cada toque no botão. Se fica sem resposta, manda de novo com o mesmo código.
- Depois de 10 segundos sem resposta, ele desiste de esperar.

Variáveis de ambiente:

- `PORT`: porta do serviço. Sem ela, 3000
- `DATABASE_FILE`: arquivo do banco (SQLite, `node:sqlite`). Sem ela, `wallet.db`
- `AUTHORIZER_URL`: endereço do autorizador, ver `docs/authorizer.md`. Sem ela, `http://localhost:4001/authorize`
- `NOTIFIER_URL`: endereço do serviço de avisos, ver `docs/notifier.md`. Sem ela, `http://localhost:4002/notices`

Banco:

- `users`: pessoas (`person`) e lojas (`shop`), com nome, documento e e-mail
- `wallets`: saldo de cada uma, em centavos

Se o arquivo não existe, é criado com alguns usuários de exemplo. Em produção ele já existe, com as pessoas e os saldos de verdade, e continua sendo usado.

Código:

- `src/server.mjs`: sobe o serviço
- `src/app.mjs`: rotas
- `src/database.mjs`: abre o banco e cria as tabelas que faltam
