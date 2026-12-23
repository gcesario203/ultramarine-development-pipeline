import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { splitPhones } from './phones.mjs';
import { register } from './register.mjs';
import { openStore } from './store.mjs';

// Registration screen of the front desk: one customer after another.
const store = openStore(fileURLToPath(new URL('../data/customers.json', import.meta.url)));
const terminal = createInterface({ input: process.stdin });
const lines = terminal[Symbol.asyncIterator]();

async function ask(question) {
  process.stdout.write(question);
  return (await lines.next()).value ?? '';
}

while (true) {
  const name = await ask('Nome (vazio para sair): ');
  if (!name) break;
  const phone = await ask('Telefone: ');
  try {
    console.log(`Cadastrado com o código ${register(store, { name, phones: splitPhones(phone) }).id}`);
  } catch (error) {
    console.log(`${error.message}. Cadastre de novo.`);
  }
}
terminal.close();
