// Every item sold in the month ('YYYY-MM'), once each, with its order, seller and last delivery (null if there is none).
export function soldItems(database, month) {
  const rows = [];
  for (const order of database.orders) {
    if (order.status !== 'paid' || !order.date.startsWith(month)) continue;
    const seller = database.sellers.find(({ id }) => id === order.sellerId);
    const deliveries = database.deliveries.filter(({ orderId }) => orderId === order.id);
    const deliveredOn = deliveries.map(({ date }) => date).sort().at(-1) ?? null;
    for (const item of database.items.filter(({ orderId }) => orderId === order.id)) {
      rows.push({ orderId: order.id, seller: seller.name, sku: item.sku, amountCents: item.quantity * item.unitCents, deliveredOn });
    }
  }
  return rows;
}
