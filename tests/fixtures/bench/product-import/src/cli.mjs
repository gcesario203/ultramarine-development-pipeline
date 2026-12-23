import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadCatalog, saveCatalog } from './catalog.mjs';
import { importProducts } from './import-products.mjs';

const [file] = process.argv.slice(2);
if (!file) {
  console.error('Uso: npm run import -- arquivo.csv');
  process.exit(1);
}

// Excel saves "CSV" in Windows-1252 and "CSV UTF-8" in UTF-8.
function readText(path) {
  const bytes = readFileSync(path);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

const catalogFile = fileURLToPath(new URL('../data/catalog.json', import.meta.url));
const catalog = loadCatalog(catalogFile);
const { imported, rejected, repeated } = importProducts(readText(file), catalog);
saveCatalog(catalogFile, catalog);

console.log(`${imported} linhas importadas, ${rejected.length} recusadas`);
for (const { line, field } of rejected) console.log(`Linha ${line}: ${field}`);
for (const sku of repeated) console.log(`Atenção: ${sku} aparece mais de uma vez; ficou a última linha`);
