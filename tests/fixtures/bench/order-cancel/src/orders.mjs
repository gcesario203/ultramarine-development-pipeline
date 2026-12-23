export function createOrders(database) {
  const find = (id) => database.orders.find((order) => order.id === id) ?? null;
  return {
    find,
    list: () => database.orders,
    ship(order) {
      order.status = 'shipped';
      return order;
    },
    cancel(order, user) {
      const shelf = database.stock[order.storeId];
      for (const { sku, quantity } of order.items) shelf[sku] += quantity;
      order.status = 'cancelled';
      order.cancelledBy = user.id;
      return order;
    },
  };
}
