// In-memory version of the tables. Production uses a database with the same shape.
export function createDatabase() {
  return {
    users: [
      { id: 'u1', name: 'Marta', role: 'admin', storeId: null },
      { id: 'u2', name: 'Heitor', role: 'manager', storeId: 'centro' },
      { id: 'u3', name: 'Lia', role: 'manager', storeId: 'praia' },
      { id: 'u4', name: 'Rui', role: 'seller', storeId: 'centro' },
    ],
    orders: [
      { id: '1001', storeId: 'centro', status: 'open', items: [{ sku: 'CAD-1', quantity: 2 }] },
      { id: '1002', storeId: 'praia', status: 'paid', items: [{ sku: 'CAD-1', quantity: 1 }, { sku: 'MES-1', quantity: 1 }] },
      { id: '1003', storeId: 'centro', status: 'shipped', items: [{ sku: 'MES-1', quantity: 1 }] },
      { id: '1004', storeId: 'centro', status: 'paid', items: [{ sku: 'MES-1', quantity: 3 }] },
    ],
    stock: { centro: { 'CAD-1': 10, 'MES-1': 4 }, praia: { 'CAD-1': 6, 'MES-1': 2 } },
  };
}
