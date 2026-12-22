import test from 'node:test';
import assert from 'node:assert/strict';
import { createAuth } from '../src/auth.mjs';
import { hashPassword } from '../src/password.mjs';

const users = { ana: hashPassword('girassol') };

test('right password', () => assert.equal(createAuth({ users }).login('ana', 'girassol').ok, true));
test('wrong password', () => assert.equal(createAuth({ users }).login('ana', 'margarida').ok, false));
