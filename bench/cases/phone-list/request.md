Hoje cada cliente tem um campo `phone`, um texto livre. Preciso guardar mais de um telefone por cliente, sempre no mesmo formato. No lugar de `phone`, o cliente passa a ter `phones`, uma lista:

```json
"phones": [{ "number": "+5511987654321", "kind": "mobile" }, { "number": "+551133334444", "kind": "landline" }]
```

`number` é `+55`, o DDD e o número, só com dígitos. Com 9 dígitos começando por 9 é `mobile`; com 8 dígitos é `landline`. Qualquer outra coisa é inválida, inclusive telefone sem DDD. Aceite o que as pessoas digitam: parênteses, espaços, pontos, hífen e o `+55` ou `55` na frente.

O que precisa mudar:

- `npm run migrate -- data/customers.json` converte os clientes que já temos. Quando o campo antigo tem mais de um telefone, separados por `/` ou por vírgula, cada um vira um item da lista, na mesma ordem. O que não der para entender fica fora da lista, e o comando mostra no final o código do cliente e o texto que não entendeu.
- `register` recebe `phones`, uma lista de textos, no lugar de `phone`. Se algum for inválido, lança um erro e não grava nada.
- `sendSms` manda para o primeiro celular da lista. Se não houver celular, devolve `{ sent: false }` e não chama o provedor.
- `findByPhone` acha o cliente por qualquer um dos telefones, digitado de qualquer jeito.
- `exportCsv` mantém a coluna `telefone`, com os números separados por ` / `.
