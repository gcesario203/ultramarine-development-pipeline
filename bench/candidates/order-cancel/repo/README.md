# Pedidos
Pedidos da rede de lojas. Testes: `npm test`. Para subir: `npm start`.

| Rota | O que faz |
|---|---|
| `GET /orders` | lista os pedidos |
| `GET /orders/:id` | mostra um pedido |
| `POST /orders/:id/ship` | marca como enviado |
| `POST /orders/:id/cancel` | cancela e devolve os itens ao estoque |

Quem chama se identifica pelo cabeçalho `x-user-id`, que o portal preenche depois do login. Papéis: `admin`, `manager` (gerente) e `seller` (vendedor).
