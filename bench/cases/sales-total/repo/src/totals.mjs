// Adds up the items of each seller, in alphabetical order.
export function totalsBySeller(items) {
  const totals = new Map();
  for (const { seller, amountCents } of items) totals.set(seller, (totals.get(seller) ?? 0) + amountCents);
  return [...totals]
    .map(([seller, amountCents]) => ({ seller, amountCents }))
    .sort((a, b) => a.seller.localeCompare(b.seller));
}
