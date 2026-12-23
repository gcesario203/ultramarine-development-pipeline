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
    return send(404, { error: 'endereço não encontrado' });
  };
}
