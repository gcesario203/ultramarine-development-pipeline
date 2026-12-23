# Entregas
Data de entrega dos pedidos da loja. Testes: `npm test`.

- `src/site/checkout.mjs`: resumo da compra no site
- `src/counter/receipt.mjs`: comprovante do balcão
- `src/email/confirmation.mjs`: e-mail de confirmação do pedido
- `src/cli.mjs`: mostra os três textos para um pedido, com `npm run date -- 2026-11-16T10:30 capital`

`placedAt` é a data e a hora do pedido no horário da loja, como `2026-11-16T10:30`. `region` é `capital` ou `interior`.
