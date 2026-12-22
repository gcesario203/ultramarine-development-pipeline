import { createServer } from 'node:http';
import { createApp } from './app.mjs';
import { createDatabase } from './database.mjs';

const app = createApp(createDatabase());
createServer((request, response) => {
  const { status, body } = app.handle({
    method: request.method,
    path: request.url,
    userId: request.headers['x-user-id'],
  });
  response.writeHead(status, { 'content-type': 'application/json' });
  response.end(JSON.stringify(body));
}).listen(3000, () => console.log('http://localhost:3000'));
