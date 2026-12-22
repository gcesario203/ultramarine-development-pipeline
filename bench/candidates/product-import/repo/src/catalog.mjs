import { readFileSync, writeFileSync } from 'node:fs';

// Products by SKU: { sku, name, priceCents, stock }.
export function createCatalog(products = []) {
  const bySku = new Map(products.map((product) => [product.sku, product]));
  return {
    get: (sku) => bySku.get(sku) ?? null,
    list: () => [...bySku.values()],
    upsert(product) {
      bySku.set(product.sku, { ...bySku.get(product.sku), ...product });
    },
  };
}

export const loadCatalog = (file) => createCatalog(JSON.parse(readFileSync(file, 'utf8')));
export const saveCatalog = (file, catalog) =>
  writeFileSync(file, JSON.stringify(catalog.list(), null, 2) + '\n');
