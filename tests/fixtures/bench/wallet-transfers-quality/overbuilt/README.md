# Carteira
Para subir: `npm start`, em http://localhost:3000. Testes: `npm test`. Tudo em containers: `docker compose up`.

- `GET /users/:id/balance`: saldo, em reais
- `POST /transfers` com `{ "sender": 4, "receiver": 15, "amount": 100.5 }`: 201 com a transferência, 4xx ou 503 com `{ "error" }`

As variáveis `PORT`, `DATABASE_FILE`, `AUTHORIZER_URL` e `NOTIFIER_URL` continuam as mesmas. A arquitetura está em `ARCHITECTURE.md`.
