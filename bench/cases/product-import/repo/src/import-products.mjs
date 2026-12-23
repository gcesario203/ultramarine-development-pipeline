import { parseCsv } from './csv.mjs';

export function importProducts(text, catalog) {
  const products = parseCsv(text).map((row) => {
    const priceCents = Math.round(Number(row.preco.replaceAll('.', '').replace(',', '.')) * 100);
    const stock = Number(row.estoque);
    if (!row.sku || !row.nome || Number.isNaN(priceCents) || Number.isNaN(stock)) {
      throw new Error(`Linha inválida: ${Object.values(row).join(';')}`);
    }
    return { sku: row.sku, name: row.nome, priceCents, stock };
  });
  for (const product of products) catalog.upsert(product);
  return products.length;
}
