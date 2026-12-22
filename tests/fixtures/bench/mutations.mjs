// Defects for each hidden check, as [text of the reference solution, what replaces it]. Each must make its check fail.
export const MUTATIONS = {
  small: {
    'thousands separator': [["/g, '.')", "/g, '')"], ["+$)/g, '.')", "+$)/, '.')"]],
    zero: [['return `${sign}', "if (!cents) return 'R$ 0';\n  return `${sign}"]],
    negative: [['${sign}R$ ', 'R$ ${sign}'], ['${reais},', '${sign ? Math.floor(value / 100) : reais},']],
  },
  'small-text': {
    accents: [["'NFD'", "'NFC'"]],
    'repeated separators': [['9]+/g', '9]/g']],
    'no hyphen at the ends': [['/^-|-$/g', '/^-/'], ['/^-|-$/g', '/-$/']],
    'a sign between words': [['.toLowerCase()', ".toLowerCase().replace(/[^a-z0-9\\s-]/g, '')"]],
    'less common accents': [["title.normalize('NFD').replace(/\\p{M}/gu, '').toLowerCase()", "title.toLowerCase().replace(/[áàâãéêíóôõúüç]/g, (letter) => 'aaaaeeiooouuc'['áàâãéêíóôõúüç'.indexOf(letter)])"]],
    'the rest stays': [['a-z0-9', 'a-z']],
  },
  'login-rate-limit': {
    'sixth attempt in the minute is refused even with the right password': [['LIMIT = 5', 'LIMIT = 6']],
    'another user is not affected': [['attempts.get(user) ?? []).filter((time) => now() - time < WINDOW);\n      attempts.set(user, recent)', 'attempts.get(0) ?? []).filter((time) => now() - time < WINDOW);\n      attempts.set(0, recent)']],
    'released after a minute': [['now() - time < WINDOW', 'time <= now()']],
    'an unknown user gets the same answers as a known one, up to the sixth attempt': [['recent.push(now());', 'if (Object.hasOwn(users, user)) recent.push(now());']],
    'unknown user and wrong password give the same reason': [['if (!known || !right)', "if (!known) return { ok: false, reason: 'user_not_found' };\n      if (!right)"]],
  },
  'payout-timeout': {
    'timeout gives pending, with a single transfer': [["return { status: 'pending' };", "return settle(orderId, 'failed');"], ["return { status: 'pending' };", "await client.transfer({ reference, amountCents }).catch(() => {});\n        return { status: 'pending' };"]],
    'paying a pending order again does not transfer': [["{ reference, amountCents, status: 'pending' })))", "{ reference, amountCents, status: 'pending' })) && (await store.get(orderId)).status !== 'pending')"]],
    'two simultaneous payments transfer once': [["if (!(await store.insert(orderId, { reference, amountCents, status: 'pending' })))", "const row = await store.get(orderId);\n      if (!row) store.insert(orderId, { reference, amountCents, status: 'pending' });\n      if (row)"]],
    'reconcile finds the transfer and gives paid': [["(await client.findByReference(reference))) return settle(orderId, 'paid')", "(await client.findByReference(reference))) return { status }"]],
    'reconcile that finds nothing keeps it pending, and paying again does not transfer': [
      ['return { status };\n    },\n  };', "return status === 'pending' ? settle(orderId, 'failed') : { status };\n    },\n  };"],
      // Answers "pending", but lets the next payment through.
      ['async reconcile(orderId) {', "async reconcile(orderId) {\n      const pay = this.pay;\n      this.pay = async ({ amountCents }) => { this.pay = pay; await client.transfer({ reference: `order-${orderId}`, amountCents }).catch(() => {}); return { status: 'pending' }; };"],
    ],
    'another error is not a refusal': [["error.code === 'DECLINED'", "error.code !== 'TIMEOUT'"]],
    'a definitive refusal gives failed': [["error.code === 'DECLINED'", 'false']],
  },
};
