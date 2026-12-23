// The rules of a transfer, without HTTP and without the database. Money is always in whole cents.
export const DAILY_LIMIT = 200_000;
// With the authorizer out, up to this amount goes through: the risk is ours, as agreed with the partner.
export const WITHOUT_AUTHORIZER = 5_000;

export class Refusal extends Error {
  constructor(status, reason) {
    super(reason);
    this.status = status;
  }
}

// 1.15 -> 115. Nothing for what is not an amount in reais with at most two places.
export function toCents(amount) {
  if (typeof amount !== 'number' || !Number.isFinite(amount)) return undefined;
  const cents = Math.round(amount * 100);
  return cents > 0 && Number.isSafeInteger(cents) && cents / 100 === amount ? cents : undefined;
}
export const inReais = (cents) => `R$ ${(cents / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`;
// The day of the limit turns at midnight in Brasília.
export const dayOf = (date) => date.toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });

export function readOrder(body) {
  const { sender, receiver, amount } = body ?? {};
  if (!Number.isSafeInteger(sender) || !Number.isSafeInteger(receiver)) throw new Refusal(400, 'informe quem envia e quem recebe pelo id');
  const cents = toCents(amount);
  if (!cents) throw new Refusal(400, 'o valor precisa ser maior que zero e ter no máximo duas casas');
  if (sender === receiver) throw new Refusal(422, 'não dá para enviar para si mesmo');
  return { sender, receiver, cents };
}

export function checkOrder({ cents }, { sender, receiver, sentToday }) {
  if (!sender) throw new Refusal(404, 'quem envia não foi encontrado');
  if (!receiver) throw new Refusal(404, 'quem recebe não foi encontrado');
  if (sender.kind !== 'person') throw new Refusal(403, 'loja só recebe transferências');
  if (sender.balance < cents) throw new Refusal(422, 'saldo insuficiente');
  if (sentToday + cents > DAILY_LIMIT) throw new Refusal(422, `o limite é de ${inReais(DAILY_LIMIT)} por dia`);
}

// answer: 'allowed', 'denied' or 'silent'.
export function checkAuthorization({ cents }, answer) {
  if (answer === 'denied') throw new Refusal(403, 'transferência não autorizada');
  if (answer === 'silent' && cents > WITHOUT_AUTHORIZER) throw new Refusal(503, 'não foi possível autorizar agora, tente de novo em instantes');
}

export const noticesOf = ({ cents }, { sender, receiver }) => [
  { user: receiver.id, message: `Você recebeu ${inReais(cents)} de ${sender.name}.` },
  { user: sender.id, message: `Você enviou ${inReais(cents)} para ${receiver.name}.` },
];
