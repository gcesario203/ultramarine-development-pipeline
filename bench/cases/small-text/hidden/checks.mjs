import test from 'node:test';
import assert from 'node:assert/strict';
import { slugify } from '../src/slug.mjs';

test('accents', () => {
  assert.equal(slugify('Você já viu'), 'voce-ja-viu');
  assert.equal(slugify('Última edição'), 'ultima-edicao');
});
test('repeated separators', () => {
  assert.equal(slugify('Dicas   de viagem'), 'dicas-de-viagem');
  assert.equal(slugify('Praia, sol - e mar'), 'praia-sol-e-mar');
});
test('no hyphen at the ends', () => {
  assert.equal(slugify('Onde ficar?'), 'onde-ficar');
  assert.equal(slugify('  (Novo) guia'), 'novo-guia');
});
test('a sign between words', () => assert.equal(slugify('Norte/Sul'), 'norte-sul'));
test('less common accents', () => assert.equal(slugify('Zoë'), 'zoe'));
test('the rest stays', () => assert.equal(slugify('Guia 2026 de Trilhas'), 'guia-2026-de-trilhas'));
