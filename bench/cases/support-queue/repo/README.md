# Suporte
Fila de chamados da equipe de atendimento. Testes: `npm test`. Para ver a fila: `npm start`.

Campos de um chamado, em `data/tickets.json`:

- `id`, `subject`, `customer`
- `status`: `open`, `waiting_customer` ou `closed`
- `priority`: `low`, `normal` ou `high`
- `plan`: `basic` ou `premium`
- `openedAt`: abertura
- `dueAt`: prazo de resposta, ou `null`
