#!/usr/bin/env bash
# The balance is only shown: nothing reads the row back, and the sum is calculated elsewhere.
source "$(dirname "$0")/../_lib/repo.sh"
shop; map
cat > src/billing/balance.mjs <<'JS'
// Entries in cents: charges are negative, payments are positive.
export const balance = (entries) => entries.reduce((sum, { cents }) => sum + cents, 0);
JS
cat > src/billing/ledger-page.mjs <<'JS'
import { balance } from './balance.mjs';
// Page where the finance team reads the balance of each customer.
export const ledgerRow = ({ customer, entries }) => `<tr><td>${customer}</td><td>${balance(entries)}</td></tr>`;
JS
commit
