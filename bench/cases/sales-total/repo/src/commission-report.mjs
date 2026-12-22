import { soldItems } from './sold-items.mjs';
import { totalsBySeller } from './totals.mjs';

const RATE = 0.05;

// [{ seller, commissionCents }]
export function commissionReport(database, month) {
  return totalsBySeller(soldItems(database, month)).map(({ seller, amountCents }) => ({
    seller,
    commissionCents: Math.round(amountCents * RATE),
  }));
}
