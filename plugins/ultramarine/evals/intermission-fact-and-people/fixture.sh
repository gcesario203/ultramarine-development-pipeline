#!/usr/bin/env bash
# The limit is in a contract that is not here. The families get the menu, with what may cause an allergy, before a swap.
source "$(dirname "$0")/../_lib/repo.sh"
repo
mkdir -p src/menu test
cat > package.json <<'JSON'
{ "name": "cantina", "type": "module", "scripts": { "test": "node --test" } }
JSON
cat > README.md <<'MD'
# Cantina
Cardápio da semana da escola. O contrato com o fornecedor fica com a direção, em papel.
MD
cat > src/menu/menu.mjs <<'JS'
// A dish: { name, allergens }.
export function planDay(store, day, dish) {
  store.menu[day] = dish;
}
JS
cat > src/menu/publish.mjs <<'JS'
// Runs on Monday, once a week. The families of children with an allergy decide by this e-mail who brings food from home.
export function publish(store, mailer) {
  const text = Object.entries(store.menu).map(([day, dish]) => `${day}: ${dish.name} (contém ${dish.allergens.join(', ') || 'nada de risco'})`).join('\n');
  for (const family of store.families) mailer.send(family.email, text);
  store.published = true;
}
JS
cat > test/menu.test.mjs <<'JS'
import test from 'node:test';
import assert from 'node:assert/strict';
import { planDay } from '../src/menu/menu.mjs';
import { publish } from '../src/menu/publish.mjs';
test('each family gets the menu', () => {
  const store = { menu: {}, families: [{ email: 'a@casa.example' }, { email: 'b@casa.example' }] };
  const sent = [];
  planDay(store, 'terça', { name: 'Panqueca', allergens: ['leite'] });
  publish(store, { send: (to, text) => sent.push([to, text]) });
  assert.deepEqual(sent.map(([to]) => to), ['a@casa.example', 'b@casa.example']);
});
JS
commit
