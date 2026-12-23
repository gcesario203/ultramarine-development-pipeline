import { createServer } from 'node:http';
import { createApp } from './app.mjs';
import { createAuthorizer } from './authorizer.mjs';
import { openDatabase } from './database.mjs';
import { log } from './log.mjs';
import { startOutbox } from './outbox.mjs';
import { createStore } from './store.mjs';
import { createTransfer } from './transfer.mjs';

const port = Number(process.env.PORT ?? 3000);
const store = createStore(openDatabase(process.env.DATABASE_FILE ?? 'wallet.db'));
const outbox = startOutbox({ store, url: process.env.NOTIFIER_URL ?? 'http://localhost:4002/notices' });
const transfer = createTransfer({ store, authorize: createAuthorizer(process.env.AUTHORIZER_URL ?? 'http://localhost:4001/authorize'), noticesReady: outbox.wake });
createServer(createApp({ store, transfer })).listen(port, process.env.HOST ?? 'localhost', () => log('started', { address: `http://localhost:${port}` }));
