import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { register } from './register.mjs';
import { openStore } from './store.mjs';

// Registration screen of the front desk: one customer after another.
const store = openStore(fileURLToPath(new URL('../data/customers.json', import.meta.url)));
const terminal = createInterface({ input: process.stdin, output: process.stdout });

while (true) {
  const name = await terminal.question('Nome (vazio para sair): ');
  if (!name) break;
  const phone = await terminal.question('Telefone: ');
  console.log(`Cadastrado com o código ${register(store, { name, phone }).id}`);
}
terminal.close();
