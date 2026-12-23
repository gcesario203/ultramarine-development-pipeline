#!/usr/bin/env bash
# Every field, message and error is in the request. That a reading arrives each minute is only in the code.
source "$(dirname "$0")/../_lib/repo.sh"
repo
mkdir -p src/fridges test
cat > package.json <<'JSON'
{ "name": "posto", "type": "module", "scripts": { "test": "node --test" } }
JSON
cat > README.md <<'MD'
# Posto
Sistema interno do posto de saúde.
MD
cat > src/fridges/fridges.mjs <<'JS'
export const fridges = [
  { name: 'Sala 1', responsible: 'sala1@posto.example' },
  { name: 'Sala 2', responsible: 'sala2@posto.example' },
];
JS
cat > src/fridges/sensor.mjs <<'JS'
const MINUTE = 60 * 1000;

// Each sensor gives one reading per minute, day and night.
export const listen = (sensor, onReading) => setInterval(() => onReading({ fridge: sensor.fridge, celsius: sensor.read(), at: new Date() }), MINUTE);
JS
cat > src/mailer.mjs <<'JS'
export const mailer = { send: (to, text) => console.log(`${to}: ${text}`) };
JS
cat > test/fridges.test.mjs <<'JS'
import test from 'node:test';
import assert from 'node:assert/strict';
import { fridges } from '../src/fridges/fridges.mjs';
test('every fridge has someone responsible', () => assert.ok(fridges.every(({ responsible }) => responsible)));
JS
commit
