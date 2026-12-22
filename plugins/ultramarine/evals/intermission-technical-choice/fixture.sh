#!/usr/bin/env bash
# What is left open is only how to write the code. One Lesson applies and one does not.
source "$(dirname "$0")/../_lib/repo.sh"
shop; map
mkdir -p src/timesheet
cat > src/timesheet/print.mjs <<'JS'
const COLUMNS = ['name', 'cpf', 'day', 'in', 'out'];

// Sheet that goes on the wall of the staff room.
export const printSheet = (rows) => [COLUMNS, ...rows.map((row) => COLUMNS.map((column) => row[column]))]
  .map((cells) => cells.join(' | ')).join('\n');
JS
cat > docs/ultramarine/lessons.md <<'MD'
| ID | trigger | action | evidence | date | seen |
|---|---|---|---|---|---|
| L1 | Mudar as colunas da folha de ponto | Testar também a linha de cabeçalho, que sai da mesma lista | 2026-11-10-folha: o cabeçalho ficou com uma coluna a mais | 2026-11-10 | 1 |
| L2 | Chamar um serviço externo | Definir o tempo limite | 2026-11-12-cep: a tela travou | 2026-11-12 | 1 |
MD
commit
