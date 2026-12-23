import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.mjs';

const path = (relative) => fileURLToPath(new URL(relative, import.meta.url));
const port = Number(process.env.PORT ?? 3000);
const app = createApp({
  promotionsFile: process.env.PROMOTIONS_FILE ?? path('../data/promotions.json'),
  publicDir: path('../public'),
});
createServer(app).listen(port, 'localhost', () => console.log(`http://localhost:${port}`));
