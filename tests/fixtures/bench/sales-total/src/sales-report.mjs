import { soldItems } from './sold-items.mjs';
import { totalsBySeller } from './totals.mjs';

// { sellers: [{ seller, amountCents }], totalCents, lastDelivery }
export function salesReport(database, month) {
  const items = soldItems(database, month);
  return {
    sellers: totalsBySeller(items),
    totalCents: items.reduce((sum, { amountCents }) => sum + amountCents, 0),
    lastDelivery: items.map(({ deliveredOn }) => deliveredOn).filter(Boolean).sort().at(-1) ?? null,
  };
}
