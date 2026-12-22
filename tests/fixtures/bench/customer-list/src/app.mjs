import { customersScreen } from './screen.mjs';

// handle(url) returns { status, type, body }.
export function createApp(customers) {
  const json = (status, value) => ({ status, type: 'application/json', body: JSON.stringify(value) });
  return {
    handle(url) {
      const { pathname, searchParams } = new URL(url, 'http://localhost');
      const q = searchParams.get('q') ?? '';
      const page = Number(searchParams.get('page') ?? 1);
      const valid = Number.isSafeInteger(page) && page >= 1;
      if (pathname === '/api/customers') {
        return valid ? json(200, customers.search({ q, page })) : json(400, { error: 'invalid_page' });
      }
      if (pathname === '/customers') {
        return { status: 200, type: 'text/html', body: customersScreen({ ...customers.search({ q, page: valid ? page : 1 }), q }) };
      }
      return json(404, { error: 'not_found' });
    },
  };
}
