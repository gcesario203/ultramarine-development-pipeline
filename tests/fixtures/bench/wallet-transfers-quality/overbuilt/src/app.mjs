import { createBuses } from './cqrs/bus.mjs';
import { EventStore } from './events/event-store.mjs';
import { createLedger } from './ledger.mjs';

const REASONS = {
  body: [400, 'pedido inválido'], user: [404, 'usuário não encontrado'], shop: [403, 'loja não envia dinheiro'], balance: [422, 'saldo insuficiente'], limit: [422, 'limite do dia atingido'],
  running: [409, 'esta transferência já está em andamento'], denied: [403, 'o autorizador negou a transferência'], silent: [503, 'o autorizador não respondeu, tente de novo'], address: [404, 'endereço não encontrado'],
};

export function createApp({ database }) {
  const ledger = createLedger(database);
  const events = new EventStore(database);
  const { commands, queries } = createBuses();
  queries.register('GetBalance', (id) => ledger.balance(id));
  commands
    .register('HoldMoney', (order) => { const held = ledger.hold(order); if (held.number) events.append(`operation-${held.number}`, 'MoneyHeld', order); return held; })
    .register('FinishTransfer', (held) => { const done = ledger.finish(held); events.append(`operation-${held.number}`, 'TransferFinished', {}); return done; })
    .register('UndoTransfer', (held) => { ledger.undo(held); events.append(`operation-${held.number}`, 'TransferUndone', {}); });

  async function ask({ sender, receiver, cents }) {
    const query = new URLSearchParams({ sender, receiver, amount: (cents / 100).toFixed(2) });
    try {
      const response = await fetch(`${process.env.AUTHORIZER_URL ?? 'http://localhost:4001/authorize'}?${query}`, { signal: AbortSignal.timeout(3000) });
      const { authorized } = JSON.parse(await response.text());
      if (response.status === 200 && authorized === true) return 'yes';
      if (response.status === 200 && authorized === false) return 'no';
    } catch { /* no answer */ }
    return cents <= 5000 ? 'yes' : 'silent';
  }

  async function transfer(request) {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    let order;
    try { order = JSON.parse(Buffer.concat(chunks)); } catch { return { reason: 'body' }; }
    const cents = /^\d{1,12}(\.\d{1,2})?$/.test(String(order?.amount)) && typeof order.amount === 'number' ? Number((order.amount * 100).toFixed(0)) : 0;
    if (!cents || !Number.isInteger(order.sender) || !Number.isInteger(order.receiver) || order.sender === order.receiver) return { reason: 'body' };
    const held = commands.dispatch({ type: 'HoldMoney', payload: { sender: order.sender, receiver: order.receiver, cents, request: request.headers['request-id'] ?? null } });
    if (held.reason || held.state === 'done') return held;
    const answer = await ask(held);
    if (answer === 'yes') return commands.dispatch({ type: 'FinishTransfer', payload: held });
    commands.dispatch({ type: 'UndoTransfer', payload: held });
    return { reason: answer === 'no' ? 'denied' : 'silent' };
  }

  return async (request, response) => {
    const send = (status, body) => response.writeHead(status, { 'content-type': 'application/json; charset=utf-8' }).end(JSON.stringify(body));
    try {
      const { pathname } = new URL(request.url, 'http://localhost');
      const [, id] = pathname.match(/^\/users\/(\d+)\/balance$/) ?? [];
      if (request.method === 'GET' && id) {
        const cents = queries.dispatch({ type: 'GetBalance', payload: Number(id) });
        return cents === undefined ? send(404, { error: REASONS.user[1] }) : send(200, { user: Number(id), balance: cents / 100 });
      }
      const { reason, number, sender, receiver, cents } = request.method === 'POST' && pathname === '/transfers' ? await transfer(request) : { reason: 'address' };
      if (reason) return send(REASONS[reason][0], { error: REASONS[reason][1] });
      return send(201, { id: number, sender, receiver, amount: cents / 100 });
    } catch (error) {
      console.error(error.code ?? error.name);
      return send(500, { error: 'erro interno' });
    }
  };
}
