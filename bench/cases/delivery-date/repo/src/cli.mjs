import { counterReceipt } from './counter/receipt.mjs';
import { confirmationEmail } from './email/confirmation.mjs';
import { checkoutSummary } from './site/checkout.mjs';

const [placedAt, region = 'capital'] = process.argv.slice(2);
if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(placedAt ?? '') || !['capital', 'interior'].includes(region)) {
  console.error('Uso: npm run date -- AAAA-MM-DDTHH:MM capital|interior');
  process.exit(1);
}
const order = { number: 1, customer: 'Cliente', items: [{ name: 'Produto', quantity: 1 }], placedAt, region };
for (const show of [checkoutSummary, counterReceipt, confirmationEmail]) console.log(`${show(order)}\n`);
