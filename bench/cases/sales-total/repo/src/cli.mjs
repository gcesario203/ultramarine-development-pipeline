import { loadDatabase } from './database.mjs';
import { salesReport } from './sales-report.mjs';
import { commissionReport } from './commission-report.mjs';

const money = (cents) => (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const [report, month] = process.argv.slice(2);
if (!/^\d{4}-\d{2}$/.test(month ?? '')) {
  console.error(`Uso: npm run ${report} -- AAAA-MM`);
  process.exit(1);
}

const database = loadDatabase();
if (report === 'commissions') {
  for (const { seller, commissionCents } of commissionReport(database, month)) {
    console.log(`${seller}: ${money(commissionCents)}`);
  }
} else {
  const { sellers, totalCents, lastDelivery } = salesReport(database, month);
  for (const { seller, amountCents } of sellers) console.log(`${seller}: ${money(amountCents)}`);
  console.log(`Total: ${money(totalCents)}`);
  console.log(`Última entrega: ${lastDelivery ?? '-'}`);
}
