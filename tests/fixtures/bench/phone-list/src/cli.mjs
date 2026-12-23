import { fileURLToPath } from 'node:url';
import { exportCsv } from './export.mjs';
import { splitPhones } from './phones.mjs';
import { register } from './register.mjs';
import { findByPhone } from './search.mjs';
import { openStore } from './store.mjs';

const store = openStore(fileURLToPath(new URL('../data/customers.json', import.meta.url)));
const [command, ...args] = process.argv.slice(2);

if (command === 'add') console.log(register(store, { name: args[0], phones: splitPhones(args[1] ?? '') }));
else if (command === 'find') console.log(findByPhone(store, args[0] ?? ''));
else if (command === 'export') process.stdout.write(exportCsv(store));
else console.error('Uso: npm run customer -- add|find|export');
