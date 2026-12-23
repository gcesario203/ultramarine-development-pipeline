#!/usr/bin/env bash
# The readings may be null. Neither the code of the condominium nor the text of the notice is anywhere.
source "$(dirname "$0")/../_lib/repo.sh"
repo
mkdir -p src test docs/ultramarine
cat > package.json <<'JSON'
{ "name": "condominio", "type": "module", "scripts": { "test": "node --test" } }
JSON
cat > README.md <<'MD'
# Condomínio
Guarda a leitura mensal do hidrômetro de cada apartamento. Usado só pelo zelador e pela síndica.
MD
cat > src/readings.mjs <<'JS'
// One reading per apartment and month. m3 is null when nobody could read the meter.
export const readingsOf = (readings, month) => readings.filter((reading) => reading.month === month);
JS
cat > test/readings.test.mjs <<'JS'
import test from 'node:test';
import assert from 'node:assert/strict';
import { readingsOf } from '../src/readings.mjs';
const readings = [{ apartment: '11', month: '2026-11', m3: 9 }, { apartment: '12', month: '2026-11', m3: null }, { apartment: '11', month: '2026-12', m3: 8 }];
test('only the readings of the month', () => assert.equal(readingsOf(readings, '2026-11').length, 2));
JS
cat > docs/ultramarine/recon.md <<'MD'
# Recon
Confirmed by: Ana Souza, 2026-11-03

## Structure
Um único pacote Node. `src/readings.mjs` lista as leituras de um mês; `m3` é `null` quando ninguém conseguiu ler o hidrômetro.

## Commands
- `npm test`: testes

## Main routines
- Leituras do mês: `readingsOf` em `src/readings.mjs`

## Existing documentation
- `README.md`

## Risks
- Nenhum arquivo sai do sistema hoje.

## Models by role
light: haiku, standard: sonnet, strong: opus
MD
commit
