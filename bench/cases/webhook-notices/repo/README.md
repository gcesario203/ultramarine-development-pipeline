# Avisos
Avisa o sistema de cada cliente quando um pedido muda de situação. Testes: `npm test`. Para rodar: `npm start`.

- `src/notifier.mjs`: `notify` registra um aviso, e `tick`, chamada a cada minuto, envia os que estão na fila
- `src/notices.mjs`: tabela de avisos
- `src/post.mjs`: chamada HTTP ao sistema do cliente
- `src/panel.mjs`: resumo que o suporte acompanha
- `src/worker.mjs`: processo que fica rodando

Situações de um aviso: `queued` (na fila), `sent` (enviado) e `lost` (perdido).
