// How many transfers a second this machine makes, with partners that answer at once. node scripts/measure.mjs
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDatabase } from '../src/database.mjs';
import { createStore } from '../src/store.mjs';
import { createTransfer } from '../src/transfer.mjs';

const folder = mkdtempSync(join(tmpdir(), 'measure-'));
const database = openDatabase(join(folder, 'wallet.db'));
const transfer = createTransfer({ store: createStore(database), authorize: async () => 'allowed', noticesReady() {} });
const TOTAL = 1000;
const from = performance.now();
for (let i = 0; i < TOTAL; i++) await transfer({ sender: 1, receiver: 4, cents: 1 }, `m${i}`);
console.log(`${Math.round(TOTAL / ((performance.now() - from) / 1000))} por segundo`);
database.close();
rmSync(folder, { recursive: true, force: true });
