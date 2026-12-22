import { customersScreen } from './screen.mjs';

// handle(url) returns { status, type, body }.
export function createApp(customers) {
  const json = (status, value) => ({ status, type: 'application/json', body: JSON.stringify(value) });
  return {
    handle(url) {
      const { pathname } = new URL(url, 'http://localhost');
      if (pathname === '/api/customers') return json(200, { customers: customers.list() });
      if (pathname === '/customers') {
        return { status: 200, type: 'text/html', body: customersScreen({ customers: customers.list() }) };
      }
      return json(404, { error: 'not_found' });
    },
  };
}
