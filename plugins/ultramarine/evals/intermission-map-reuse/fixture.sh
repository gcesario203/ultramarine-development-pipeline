#!/usr/bin/env bash
# Two things changed after the map was confirmed: the fee file, which the Mission touches,
# and the name of salesOf, which it does not.
source "$(dirname "$0")/../_lib/repo.sh"
shop; map
mv src/billing/fee.mjs src/billing/charge.mjs
sed -i 's/fee\.mjs/charge.mjs/' src/server.mjs test/fee.test.mjs
sed -i 's/salesOf/salesByMonth/' src/reports/sales.mjs
commit
