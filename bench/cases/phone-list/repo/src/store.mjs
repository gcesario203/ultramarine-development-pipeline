import { readFileSync, writeFileSync } from 'node:fs';

// Customers in a JSON file.
export function openStore(file) {
  const customers = JSON.parse(readFileSync(file, 'utf8'));
  return {
    all: () => customers,
    add(customer) {
      const id = Math.max(0, ...customers.map((other) => other.id)) + 1;
      const saved = { id, ...customer };
      customers.push(saved);
      writeFileSync(file, JSON.stringify(customers, null, 2) + '\n');
      return saved;
    },
  };
}
