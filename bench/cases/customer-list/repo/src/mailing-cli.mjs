import { writeFileSync } from 'node:fs';
import { mailingCsv } from './mailing.mjs';

const server = process.env.CUSTOMERS_URL ?? 'http://localhost:3000';
const csv = await mailingCsv(async (path) => (await fetch(server + path)).json());
writeFileSync('mailing.csv', csv);
console.log('mailing.csv gravado');
