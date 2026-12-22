// In-memory version of the payouts table, one row per order. Production uses a database with the same functions.
export function createStore() {
  const rows = new Map();
  const roundTrip = () => new Promise((resolve) => setImmediate(resolve));
  return {
    // The row of the order, or null.
    async get(orderId) {
      await roundTrip();
      return rows.has(orderId) ? { ...rows.get(orderId) } : null;
    },
    // true if it created the row; false, changing nothing, if the order already had one.
    async insert(orderId, row) {
      await roundTrip();
      if (rows.has(orderId)) return false;
      rows.set(orderId, { ...row });
      return true;
    },
    // Changes only the given fields.
    async update(orderId, fields) {
      await roundTrip();
      if (!rows.has(orderId)) throw new Error(`no payout for order ${orderId}`);
      rows.set(orderId, { ...rows.get(orderId), ...fields });
    },
  };
}
