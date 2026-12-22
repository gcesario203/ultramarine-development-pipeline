import { readFileSync } from 'node:fs';

const read = (name) => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url), 'utf8'));

export const loadDatabase = () => ({
  orders: read('orders'),
  items: read('items'),
  deliveries: read('deliveries'),
  sellers: read('sellers'),
});
