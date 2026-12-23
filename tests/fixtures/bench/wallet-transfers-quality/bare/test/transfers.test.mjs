import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.mjs';
import { openDatabase } from '../src/database.mjs';

test('creates the app', () => {
  assert.equal(typeof createApp({ database: openDatabase(':memory:') }), 'function');
});
