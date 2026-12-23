#!/usr/bin/env bash
# A dear calculation that no index helps. The address is the same for everybody; the session says who asks and from which company.
source "$(dirname "$0")/../_lib/repo.sh"
repo
mkdir -p src/pension test
cat > package.json <<'JSON'
{ "name": "previdencia", "type": "module", "scripts": { "test": "node --test" } }
JSON
cat > README.md <<'MD'
# Previdência
Portal dos planos de previdência de várias empresas. Uma única instância Node, com SQLite (`node:sqlite`). A matrícula do funcionário é única só dentro da empresa dele.
MD
cat > src/pension/projection.mjs <<'JS'
// Simulates 500 thousand scenarios up to retirement. Takes about 3 seconds on the server.
export function project({ balanceCents, monthlyCents, birthYear }, random = Math.random) {
  const months = (birthYear + 65) * 12 - new Date().getFullYear() * 12;
  const results = [];
  for (let scenario = 0; scenario < 500000; scenario++) {
    let total = balanceCents;
    for (let month = 0; month < months; month++) total = total * (1 + (random() - 0.4) / 100) + monthlyCents;
    results.push(total);
  }
  results.sort((a, b) => a - b);
  return { low: Math.round(results[50000]), middle: Math.round(results[250000]), high: Math.round(results[450000]) };
}
JS
cat > src/pension/plans.mjs <<'JS'
export const planOf = (db, company, employee) =>
  db.prepare('SELECT balance_cents AS balanceCents, monthly_cents AS monthlyCents, birth_year AS birthYear FROM plans WHERE company = ? AND employee = ?').get(company, employee);

// Called by the page and by the nightly import of the payroll.
export const changeMonthly = (db, company, employee, cents) =>
  db.prepare('UPDATE plans SET monthly_cents = ? WHERE company = ? AND employee = ?').run(cents, company, employee);
JS
cat > src/pension/http.mjs <<'JS'
import { planOf, changeMonthly } from './plans.mjs';
import { project } from './projection.mjs';

// GET /projection. `session` comes from the login: { company, employee }.
export const getProjection = (db, session) => ({ status: 200, body: project(planOf(db, session.company, session.employee)) });

// PUT /monthly
export function putMonthly(db, session, { cents }) {
  if (!Number.isInteger(cents) || cents < 0) return { status: 400 };
  changeMonthly(db, session.company, session.employee, cents);
  return { status: 204 };
}
JS
draft 2026-12-20-fast-projection.md <<'MD'
# Projeção que abre na hora
## Problem / Out of scope
A projeção da aposentadoria leva 3 segundos a cada abertura, e cada pessoa abre a página várias vezes no mesmo dia. Enquanto calcula, o portal inteiro para. Fora de escopo: mudar a conta ou o número de cenários.
## Criteria
| ID | Criterion | How it will be proven |
|---|---|---|
| C1 | A partir da segunda abertura no dia, `GET /projection` responde em até 100 ms | `npm test` |
| C2 | Quem muda a contribuição mensal vê a projeção nova na abertura seguinte | `npm test` |
| C3 | Uma mudança feita pela importação da folha aparece em até 1 hora | `npm test` |
## Assumptions
- São 8 mil pessoas, em 12 empresas.
MD
commit
