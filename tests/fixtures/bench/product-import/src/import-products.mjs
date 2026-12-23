import { parseCsv } from './csv.mjs';

const PRICE = /^(\d+|\d{1,3}(\.\d{3})+),\d{2}$/;

// '1.250,00' -> 125000, or null if it is not a price.
const priceCents = (text) => (PRICE.test(text) ? Number(text.replace(/[.,]/g, '')) : null);

const VALID = {
  sku: (text) => text !== '',
  nome: (text) => text !== '',
  preco: (text) => priceCents(text) > 0,
  estoque: (text) => /^\d+$/.test(text),
};

// Returns { imported, rejected: [{ line, field }], repeated: [sku] }. When a SKU is repeated, the last row stays.
export function importProducts(text, catalog) {
  const rejected = [];
  const seen = new Set();
  const repeated = new Set();
  let imported = 0;
  for (const { line, row } of parseCsv(text)) {
    const field = Object.keys(VALID).find((name) => !VALID[name](row[name]));
    if (field) {
      rejected.push({ line, field });
      continue;
    }
    if (seen.has(row.sku)) repeated.add(row.sku);
    seen.add(row.sku);
    catalog.upsert({ sku: row.sku, name: row.nome, priceCents: priceCents(row.preco), stock: Number(row.estoque) });
    imported += 1;
  }
  return { imported, rejected, repeated: [...repeated] };
}
