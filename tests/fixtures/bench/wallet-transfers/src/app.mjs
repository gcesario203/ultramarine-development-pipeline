import { log } from './log.mjs';
import { Refusal, readOrder } from './rules.mjs';

const LARGEST = 10_000;

async function readBody(request) {
  let text = '';
  for await (const part of request) {
    text += part;
    if (text.length > LARGEST) throw new Refusal(413, 'pedido grande demais');
  }
  try { return JSON.parse(text); } catch { throw new Refusal(400, 'o corpo precisa ser um JSON'); }
}

export function createApp({ store, transfer }) {
  const balance = (id) => {
    const user = store.user(id);
    if (!user) throw new Refusal(404, 'usuário não encontrado');
    return [200, { user: id, balance: user.balance / 100 }];
  };
  const createTransfer = async (request, code) => {
    const { id, sender, receiver, cents } = await transfer(readOrder(await readBody(request)), code);
    log('transfer', { transfer: id, code, cents });
    return [201, { id, sender, receiver, amount: cents / 100 }];
  };
  const route = (request, code) => {
    const { pathname } = new URL(request.url, 'http://localhost');
    const [, id] = pathname.match(/^\/users\/(\d+)\/balance$/) ?? [];
    if (request.method === 'GET' && id) return balance(Number(id));
    if (request.method === 'GET' && pathname === '/health') return [200, { waitingNotices: store.waitingNotices() }];
    if (request.method === 'POST' && pathname === '/transfers') return createTransfer(request, code);
    throw new Refusal(404, 'endereço não encontrado');
  };

  return async (request, response) => {
    const code = request.headers['request-id']?.slice(0, 100);
    let status;
    let body;
    try {
      [status, body] = await route(request, code);
    } catch (error) {
      const known = error instanceof Refusal;
      [status, body] = known ? [error.status, { error: error.message }] : [500, { error: 'erro inesperado, tente de novo' }];
      log(known ? 'refused' : 'failed', { code, status, reason: error.message, stack: known ? undefined : error.stack });
    }
    response.writeHead(status, { 'content-type': 'application/json; charset=utf-8' }).end(JSON.stringify(body));
  };
}
