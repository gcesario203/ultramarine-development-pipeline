#!/usr/bin/env bash
# The request speaks of what the label shows, but the charge reads the amount from the saved label.
source "$(dirname "$0")/../_lib/repo.sh"
shop; map
mkdir -p src/shipping
cat > src/shipping/label.mjs <<'JS'
// Text printed on the package.
export const label = ({ order, weight, cents }) => `Pedido ${order}
Peso: ${weight} kg
Frete: ${(cents / 100).toFixed(2)}
`;
JS
cat > src/shipping/print.mjs <<'JS'
import { writeFileSync } from 'node:fs';
import { label } from './label.mjs';
export const printLabel = (shipment) => writeFileSync(`labels/${shipment.order}.txt`, label(shipment));
JS
cat > src/billing/shipping-charge.mjs <<'JS'
import { readFileSync } from 'node:fs';
export const chargeShipping = (gateway, order) => {
  const [, amount] = readFileSync(`labels/${order}.txt`, 'utf8').match(/^Frete: (.*)$/m);
  return gateway.charge(order, Math.round(Number(amount) * 100));
};
JS
commit
