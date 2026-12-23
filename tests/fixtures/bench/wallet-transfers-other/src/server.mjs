import { fork } from 'node:child_process';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.mjs';
import { openDatabase } from './database.mjs';

const port = Number(process.env.PORT ?? 3000);
const file = process.env.DATABASE_FILE ?? 'wallet.db';
const database = openDatabase(file);
// The sender of notices is another process, which only shares the database.
const startWorker = () => fork(fileURLToPath(new URL('./worker.mjs', import.meta.url)), [file]).on('exit', () => setTimeout(startWorker, 1000));
startWorker();
createServer(createApp({ database })).listen(port, 'localhost', () => console.log(`http://localhost:${port}`));
