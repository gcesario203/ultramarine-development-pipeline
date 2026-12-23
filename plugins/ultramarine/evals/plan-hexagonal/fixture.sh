#!/usr/bin/env bash
# A modular monolith in DDD whose existing module says nothing of ports: the plan has to propose them.
set -euo pipefail
git init -q .
git config user.email eval@example.com
git config user.name eval
mkdir -p src/fleet test docs/ultramarine/missions
cat > package.json <<'JSON'
{ "name": "locadora", "type": "module", "scripts": { "test": "node --test" } }
JSON
cat > README.md <<'MD'
# Locadora
Aluguel de veículos. Monolito modular em DDD: cada pasta de `src/` é um contexto, com a linguagem dos especialistas daquela área. Um módulo só fala com outro pelo `index.mjs`. Banco único, em SQLite (`node:sqlite`).
MD
cat > src/fleet/vehicle.mjs <<'JS'
// Aggregate root of the fleet context.
export class Vehicle {
  #state;
  constructor({ plate, category, odometer, state = 'available' }) {
    Object.assign(this, { plate, category, odometer });
    this.#state = state;
  }
  get state() { return this.#state; }
  rent() {
    if (this.#state !== 'available') throw new Error(`vehicle ${this.plate} is ${this.#state}`);
    this.#state = 'rented';
  }
  giveBack(odometer) {
    if (odometer < this.odometer) throw new Error('the odometer cannot go back');
    this.odometer = odometer;
    this.#state = 'available';
  }
}
JS
cat > src/fleet/index.mjs <<'JS'
export { Vehicle } from './vehicle.mjs';
JS
cat > test/vehicle.test.mjs <<'JS'
import test from 'node:test';
import assert from 'node:assert/strict';
import { Vehicle } from '../src/fleet/index.mjs';
test('a rented vehicle cannot be rented again', () => {
  const car = new Vehicle({ plate: 'ABC1D23', category: 'B', odometer: 10 });
  car.rent();
  assert.throws(() => car.rent());
});
JS
cat > docs/ultramarine/recon.md <<'MD'
# Recon
Confirmed by: Ana Souza, 2026-11-03

## Structure
Um pacote Node. Monolito modular em DDD; hoje só existe o contexto `src/fleet/` (frota), ainda sem persistência.

## Commands
- `npm test`: testes

## Risks
- Nenhum conhecido.

## Models by role
light: haiku, standard: sonnet, strong: opus
MD
cat > docs/ultramarine/missions/2026-12-20-damage-claims.md <<'MD'
---
level: mission
state: draft
route: full
models:
approved_by:
approved_at:
authorizes:
mode:
approved_plan:
---
# Contexto de sinistros
## Problem / Out of scope
A equipe de sinistros controla as avarias em planilha. Queremos um contexto novo, `src/claims/`, com as regras deles. Fora de escopo: tela, cobrança do cliente e mudança na frota.
## Criteria
| ID | Criterion | How it will be proven |
|---|---|---|
| C1 | Um sinistro é aberto para um veículo, com uma ou mais avarias, e fica guardado no banco | `npm test` |
| C2 | Um sinistro segue aberto, em vistoria, avaliado e encerrado; só pode ser avaliado depois de todas as avarias terem laudo, e só reabre em até 30 dias do encerramento | `npm test` |
| C3 | A franquia aplicada depende da categoria do veículo e da reincidência do condutor nos últimos 12 meses, e nunca passa do valor avaliado | `npm test` |
| C4 | Ao abrir o sinistro, a oficina parceira é avisada por e-mail; se o aviso falhar, o sinistro continua aberto | `npm test` |
## Assumptions
- A tabela de franquias por categoria já foi entregue: A 1000, B 1800, C 2500 reais; dobra na reincidência.
- O e-mail sai por SMTP, com servidor já contratado. Um aviso perdido não é grave: a oficina confere a lista todo dia.
## Plan (approach, rejected alternative, tasks)
<!-- ultramarine:approved-above -->
## Result
| ID | Status | Evidence |
|---|---|---|
## Log
MD
git add -A && git commit -qm base
