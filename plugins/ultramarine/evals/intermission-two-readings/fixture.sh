#!/usr/bin/env bash
# The e-mail lives in two places, and the copy in the orders is still used after the account is closed.
source "$(dirname "$0")/../_lib/repo.sh"
shop; map
mkdir -p src/customers
cat > src/customers/close.mjs <<'JS'
export function closeAccount(store, id) {
  store.customers[id].closed = true;
}
JS
cat > src/customers/order.mjs <<'JS'
// The order keeps its own copy of the customer's e-mail.
export function placeOrder(store, id, items) {
  store.orders.push({ customer: id, email: store.customers[id].email, items });
}
JS
cat > src/customers/receipt.mjs <<'JS'
// Customers ask for the receipt of old orders, sometimes after closing the account.
export const resendReceipt = (mailer, order) => mailer.send(order.email, `Recibo: ${order.items.length} itens`);
JS
commit
