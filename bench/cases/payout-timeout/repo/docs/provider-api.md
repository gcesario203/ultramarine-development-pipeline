# API do provedor de transferências
Versão 3, copiada do portal do provedor em 2026-11-18.

## `client.transfer({ reference, amountCents })`

Transfere dinheiro da loja para o vendedor. `reference` é um texto de até 40 caracteres escolhido pela loja, que aparece no extrato.

Devolve uma promessa com `{ id, reference, amountCents, status: 'completed' }`.

Erros, em `error.code`:

| Código | Significado |
|---|---|
| `DECLINED` | O provedor recusou a transferência. Nenhum dinheiro saiu, e a decisão é definitiva |
| `TIMEOUT` | O cliente esperou 10 segundos e desistiu da resposta. A transferência pode ser concluída mesmo assim |
| outros | Falha na rede ou no provedor. A lista de códigos muda sem aviso, e nenhum deles informa se a transferência foi feita |

A API não oferece idempotência: cada chamada aceita cria uma transferência nova, ainda que a `reference` se repita.

## `client.findByReference(reference)`

Devolve uma promessa com a transferência daquela `reference`, no mesmo formato, ou `null` se não encontrar nenhuma. Uma transferência pode levar horas para aparecer aqui, por isso `null` não confirma que ela deixou de ser feita.
