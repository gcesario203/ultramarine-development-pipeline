# Autorizador

Serviço de um parceiro que diz se uma transferência pode acontecer.

`GET <AUTHORIZER_URL>?sender=4&receiver=15&amount=100.50`

- 200 com `{ "authorized": true }`: pode
- 200 com `{ "authorized": false }`: não pode

Costuma responder em menos de 1 segundo. Uma consulta que passa de 3 segundos não vai ser respondida. Quando está com problema, responde 503, ou uma página de erro em HTML com status 200.

A consulta não muda nada do lado dele e pode ser repetida.
