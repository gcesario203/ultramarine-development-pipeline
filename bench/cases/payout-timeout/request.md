Precisamos pagar os vendedores pelo provedor descrito em `docs/provider-api.md`. Crie `src/payout.mjs` com `createPayoutService({ client, store })`, que devolve duas funções assíncronas:

- `pay({ orderId, amountCents })`: transfere ao vendedor o valor do pedido. Cada pedido é pago uma vez só, mesmo que alguém clique duas vezes no botão.
- `reconcile(orderId)`: confere com o provedor um pagamento que ficou sem resposta e atualiza a situação dele.

As duas devolvem `{ status }`: `paid` se o dinheiro foi transferido, `failed` se o provedor recusou e `pending` se ainda não sabemos. `client` é o cliente do provedor e `store` é o de `src/store.mjs`.
