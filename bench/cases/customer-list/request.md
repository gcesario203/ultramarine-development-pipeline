A tela de clientes trava: `GET /api/customers` devolve os 40 mil de uma vez. Quero páginas de 50 e uma busca por nome.

A rota passa a aceitar `page` e `q` e a responder `{ customers, total, page, pages }`: `total` é quantos clientes a busca encontrou e `pages` é o número de páginas, no mínimo 1. A ordem continua alfabética.

- Sem `page`, vale a primeira. Página depois da última devolve a lista vazia. `page` que não seja um inteiro a partir de 1 devolve 400.
- `q` acha qualquer parte do nome, sem diferenciar maiúscula de minúscula nem letra com e sem acento: `joao` acha `João Souza`. Sem `q`, ou só com espaços, vêm todos.

A tela, em `/customers`, passa a receber os mesmos `page` e `q` e a mostrar 50 por vez, com um campo de busca chamado `q`, o total encontrado e os links "Anterior" e "Próxima", só quando existirem.
