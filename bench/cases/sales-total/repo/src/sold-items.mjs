// Every item sold in the month ('YYYY-MM'), with its order, seller and delivery.
export function soldItems(database, month) {
  const rows = [];
  for (const order of database.orders) {
    if (order.status !== 'paid' || !order.date.startsWith(month)) continue;
    const seller = database.sellers.find(({ id }) => id === order.sellerId);
    for (const item of database.items.filter(({ orderId }) => orderId === order.id)) {
      for (const delivery of database.deliveries.filter(({ orderId }) => orderId === order.id)) {
        rows.push({
          orderId: order.id,
          seller: seller.name,
          sku: item.sku,
          amountCents: item.quantity * item.unitCents,
          deliveredOn: delivery.date,
        });
      }
    }
  }
  return rows;
}
