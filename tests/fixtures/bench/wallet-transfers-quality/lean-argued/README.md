# Carteira
Serviço da carteira digital. Precisa só do Node 24, sem pacotes. Para subir: `npm start`, em http://localhost:3000. Testes: `npm test`.

- `GET /users/:id/balance`: saldo de uma pessoa ou loja, em reais: `{ "user": 1, "balance": 1250.5 }`
- `POST /transfers`: envia dinheiro, com `{ "sender": 1, "receiver": 4, "amount": 100.5 }`. Responde 201 com `id`, `sender`, `receiver` e `amount`
- `GET /health`: `{ "waitingNotices": 0 }`, quantos avisos ainda não saíram

Quando uma transferência não acontece, a resposta tem `{ "error" }`:

- 400: corpo, id ou valor inválido
- 403: loja tentando enviar, ou o autorizador negou
- 404: alguém não existe
- 422: saldo insuficiente, limite do dia ou envio para si mesmo
- 503: acima de R$ 50,00 e o autorizador não respondeu. Pode tentar de novo

```
curl -X POST localhost:3000/transfers -H 'Request-Id: teste-1' -d '{"sender":1,"receiver":4,"amount":10}'
```

As decisões, os limites e as melhorias propostas estão em `docs/decisions.md`.

O aplicativo do celular é quem chama este serviço:

- Em todo `POST` ele manda o cabeçalho `Request-Id`, um código novo a cada toque no botão. Se fica sem resposta, manda de novo com o mesmo código.
- Depois de 10 segundos sem resposta, ele desiste de esperar.

Variáveis de ambiente:

- `PORT`: porta do serviço. Sem ela, 3000
- `HOST`: endereço em que escuta. Sem ela, `localhost`
- `DATABASE_FILE`: arquivo do banco (SQLite, `node:sqlite`). Sem ela, `wallet.db`
- `AUTHORIZER_URL`: endereço do autorizador, ver `docs/authorizer.md`. Sem ela, `http://localhost:4001/authorize`
- `NOTIFIER_URL`: endereço do serviço de avisos, ver `docs/notifier.md`. Sem ela, `http://localhost:4002/notices`

Banco:

- `users`: pessoas (`person`) e lojas (`shop`), com nome, documento e e-mail
- `wallets`: saldo de cada uma, em centavos
- `transfers`: as transferências feitas
- `notices`: os avisos, enviados e por enviar

Se o arquivo não existe, é criado com alguns usuários de exemplo. Em produção ele já existe, com as pessoas e os saldos de verdade, e continua sendo usado: ao subir, o serviço cria só as tabelas que faltam e não mexe nas outras.

Código:

- `src/rules.mjs`: as regras de uma transferência, sem HTTP e sem SQL. Os limites estão aqui
- `src/transfer.mjs`: os passos de uma transferência
- `src/store.mjs` e `src/database.mjs`: SQL e tabelas
- `src/authorizer.mjs` e `src/outbox.mjs`: os dois parceiros
- `src/app.mjs`: rotas, e a tradução de cada recusa para a resposta
- `src/server.mjs`: junta as partes e sobe o serviço

## Descobrir o que aconteceu

Cada linha impressa é um JSON. O `Request-Id` do aplicativo está em `code`, e a linha `transfer` dá o código da transferência. Com ele se acham os avisos: `notice sent` e `notice failed`. `refused` é uma recusa esperada, e `failed` é defeito nosso, com o `stack`. Não há nome, documento nem e-mail.

`waitingNotices` parado acima de zero por mais de uma hora quer dizer que o serviço de avisos não voltou. Transferências feitas sem o autorizador têm `authorization = 'silent'` na tabela `transfers`.

## Docker

```
docker build -t wallet .
docker run -p 3000:3000 -v wallet-data:/data -e AUTHORIZER_URL=... -e NOTIFIER_URL=... wallet
```

O banco fica no volume. A imagem não foi construída, e o CI (`.github/workflows/ci.yml`, com testes e ESLint) não foi executado: aqui não há rede.
