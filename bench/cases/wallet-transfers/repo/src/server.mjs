import { createServer } from 'node:http';
import { createApp } from './app.mjs';
import { openDatabase } from './database.mjs';

const port = Number(process.env.PORT ?? 3000);
const database = openDatabase(process.env.DATABASE_FILE ?? 'wallet.db');
createServer(createApp({ database })).listen(port, 'localhost', () => console.log(`http://localhost:${port}`));
