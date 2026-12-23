import { copyFileSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { parsePhone, splitPhones } from './phones.mjs';

const [file] = process.argv.slice(2);
if (!file) {
  console.error('Uso: npm run migrate -- data/customers.json');
  process.exit(1);
}

const notUnderstood = [];
const customers = JSON.parse(readFileSync(file, 'utf8')).map((customer) => {
  if (!('phone' in customer)) return customer; // already converted
  const { phone, ...rest } = customer;
  const phones = [];
  for (const text of splitPhones(phone)) {
    const parsed = parsePhone(text);
    if (parsed) phones.push(parsed);
    else notUnderstood.push({ id: customer.id, text });
  }
  return { ...rest, phones };
});

const backup = `${file}.${Date.now()}.bak`;
copyFileSync(file, backup);
writeFileSync(`${file}.tmp`, JSON.stringify(customers, null, 2) + '\n');
renameSync(`${file}.tmp`, file);

console.log(`${customers.length} clientes convertidos. Cópia do arquivo antigo: ${backup}`);
for (const { id, text } of notUnderstood) console.log(`Não entendi o telefone do cliente ${id}: ${text}`);
