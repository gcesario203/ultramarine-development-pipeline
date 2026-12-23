# Serviço de avisos

Serviço de um parceiro que manda e-mails.

`POST <NOTIFIER_URL>` com `{ "to": "ana@example.com", "message": "texto do aviso" }`

- 202: aceito, e o e-mail será enviado
- 503: fora do ar. Este aviso não será enviado

Cai umas duas vezes por semana, por alguns segundos ou por até uma hora. Pode também não responder. Um mesmo aviso só deve ser mandado de novo depois de 1 segundo.

O atendimento conta que um aviso com mais de 20 segundos de atraso, depois que o serviço volta, já vira ligação de cliente.
