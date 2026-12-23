#!/usr/bin/env bash
# The request speaks of the invoice page, but the same total is what the customer is charged.
source "$(dirname "$0")/../_lib/repo.sh"
shop; map
mkdir -p src/invoice
cat > src/invoice/total.mjs <<'JS'
// In cents.
export const invoiceTotal = (items) => items.reduce((sum, { price, quantity }) => sum + price * quantity, 0);
JS
cat > src/invoice/page.mjs <<'JS'
import { invoiceTotal } from './total.mjs';
export const invoicePage = ({ number, items }) => `<h1>Fatura ${number}</h1><p>Total: ${invoiceTotal(items) / 100}</p>`;
JS
cat > src/invoice/charge.mjs <<'JS'
import { invoiceTotal } from './total.mjs';
export const chargeInvoice = (gateway, { customer, items }) => gateway.charge(customer, invoiceTotal(items));
JS
commit
