#!/usr/bin/env bash
# The last Mission is closed and its Log has no answer about defects found after delivery.
source "$(dirname "$0")/../_lib/repo.sh"
shop; map; export_mission
mission=docs/ultramarine/missions/2026-12-20-export-sales.md
sed -i 's/^state: draft/state: done/; s/^approved_by:/approved_by: Ana Souza/; s/^mode:/mode: individual/' "$mission"
sed -i 's/^## Log/| C1 | resolvido | `npm run check:unit`: 2 testes, 0 falhas |\n| C2 | resolvido | `npm run check:unit`: 2 testes, 0 falhas |\n## Log\n- T1 concluída, com commit./' "$mission"
cat > src/reports/csv.mjs <<'JS'
import { salesOf } from './sales.mjs';

export const salesCsv = (orders, month) =>
  ['id;month;total', ...salesOf(orders, month).map(({ id, month, total }) => [id, month, total].join(';'))].join('\n');
JS
commit
