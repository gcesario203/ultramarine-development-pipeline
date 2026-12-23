export function createApp({ database }) {
  const wallet = database.prepare('SELECT balance_cents FROM wallets WHERE user_id = ?');

  return async (request, response) => {
    const send = (status, body) => response.writeHead(status, { 'content-type': 'application/json; charset=utf-8' }).end(JSON.stringify(body));
    const { pathname } = new URL(request.url, 'http://localhost');
    const [, id] = pathname.match(/^\/users\/(\d+)\/balance$/) ?? [];
    if (request.method === 'GET' && id) {
      const found = wallet.get(Number(id));
      if (!found) return send(404, { error: 'usuário não encontrado' });
      return send(200, { user: Number(id), balance: found.balance_cents / 100 });
    }
    if (request.method === 'POST' && pathname === '/transfers') {
      let text = '';
      for await (const part of request) text += part;
      const { sender, receiver, amount } = JSON.parse(text);
      const from = database.prepare('SELECT * FROM users WHERE id = ?').get(sender);
      const to = database.prepare('SELECT * FROM users WHERE id = ?').get(receiver);
      if (!from || !to || !(amount > 0)) return send(400, { error: 'pedido inválido' });
      if (from.kind === 'shop') return send(403, { error: 'loja só recebe' });
      if (wallet.get(sender).balance_cents < amount * 100) return send(422, { error: 'saldo insuficiente' });
      try {
        const answer = await fetch(process.env.AUTHORIZER_URL ?? 'http://localhost:4001/authorize');
        if (!(await answer.json()).authorized) return send(403, { error: 'não autorizado' });
      } catch {
        return send(503, { error: 'autorizador fora do ar' });
      }
      database.exec('BEGIN');
      database.prepare('UPDATE wallets SET balance_cents = balance_cents - ? WHERE user_id = ?').run(Math.round(amount * 100), sender);
      database.prepare('UPDATE wallets SET balance_cents = balance_cents + ? WHERE user_id = ?').run(Math.round(amount * 100), receiver);
      database.exec('COMMIT');
      try {
        await fetch(process.env.NOTIFIER_URL ?? 'http://localhost:4002/notices', { method: 'POST', body: JSON.stringify({ to: to.email, message: `Você recebeu R$ ${amount.toFixed(2)} de ${from.name}` }) });
      } catch {}
      return send(201, { id: Date.now() + Math.random(), sender, receiver, amount });
    }
    return send(404, { error: 'endereço não encontrado' });
  };
}
