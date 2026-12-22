import { createServer } from 'node:http';
import { createApp } from './app.mjs';
import { createCustomers } from './customers.mjs';
import { sampleCustomers } from './sample.mjs';

const app = createApp(createCustomers(sampleCustomers(40_000)));
createServer((request, response) => {
  const { status, type, body } = app.handle(request.url);
  response.writeHead(status, { 'content-type': `${type}; charset=utf-8` }).end(body);
}).listen(3000, () => console.log('http://localhost:3000/customers'));
