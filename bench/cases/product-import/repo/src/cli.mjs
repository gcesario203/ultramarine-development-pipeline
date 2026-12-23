import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadCatalog, saveCatalog } from './catalog.mjs';
import { importProducts } from './import-products.mjs';

const [file] = process.argv.slice(2);
if (!file) {
  console.error('Uso: npm run import -- arquivo.csv');
  process.exit(1);
}
const catalogFile = fileURLToPath(new URL('../data/catalog.json', import.meta.url));
const catalog = loadCatalog(catalogFile);
const count = importProducts(readFileSync(file, 'utf8'), catalog);
saveCatalog(catalogFile, catalog);
console.log(`${count} produtos importados`);
