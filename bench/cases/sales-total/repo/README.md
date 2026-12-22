# Vendas
Relatórios de vendas da loja. Testes: `npm test`.

- `npm run sales -- 2026-11`: vendas do mês por vendedor
- `npm run commissions -- 2026-11`: comissão de cada vendedor, 5% do que vendeu no mês

A venda conta no mês da data do pedido, e só entram pedidos pagos. Os dados vêm do sistema da loja, em `data/`:

- `orders.json`: pedidos
- `items.json`: itens dos pedidos, com o preço de cada unidade em centavos
- `deliveries.json`: entregas
- `sellers.json`: vendedores
