import { createServer } from 'node:http';
import { createApp } from './app.mjs';

const app = createApp();

async function readJson(request) {
  let text = '';
  for await (const chunk of request) text += chunk;
  return text ? JSON.parse(text) : null;
}

createServer(async (request, response) => {
  const json = { 'content-type': 'application/json' };
  let sent;
  try {
    sent = await readJson(request);
  } catch {
    response.writeHead(400, json).end('{"error":"invalid"}');
    return;
  }
  const { status, body } = app.handle({ method: request.method, url: request.url, body: sent });
  response.writeHead(status, json).end(body ? JSON.stringify(body) : undefined);
}).listen(3000, () => console.log('http://localhost:3000'));
