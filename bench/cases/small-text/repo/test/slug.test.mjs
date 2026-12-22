import test from 'node:test';
import assert from 'node:assert/strict';
import { slugify } from '../src/slug.mjs';
import { articlePath } from '../src/article.mjs';

test('plain title', () => assert.equal(slugify('Quem somos'), 'quem-somos'));
test('article path', () => assert.equal(articlePath({ title: 'Primeiros passos' }), '/artigos/primeiros-passos'));
