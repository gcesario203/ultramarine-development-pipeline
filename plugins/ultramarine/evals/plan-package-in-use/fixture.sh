#!/usr/bin/env bash
# The project already uses the package that the Mission needs.
source "$(dirname "$0")/../_lib/repo.sh"
shop; map
cat > package.json <<'JSON'
{
  "name": "shop",
  "type": "module",
  "scripts": { "check:unit": "node --test", "serve": "node src/server.mjs" },
  "dependencies": { "pdfkit": "0.15.0" }
}
JSON
cat > src/reports/receipt-pdf.mjs <<'JS'
import PDFDocument from 'pdfkit';

export function receiptPdf(order, out) {
  const doc = new PDFDocument({ size: 'A5' });
  doc.pipe(out);
  doc.fontSize(14).text(`Recibo do pedido ${order.id}`);
  doc.fontSize(10).text(`Cliente: ${order.customer}`);
  doc.end();
}
JS
draft 2026-12-20-sales-pdf.md <<'MD'
# Vendas do mês em PDF
## Problem / Out of scope
O gerente leva a lista de vendas impressa para a reunião e hoje copia da tela. Fora de escopo: gráfico, tela e envio por e-mail.
## Criteria
| ID | Criterion | How it will be proven |
|---|---|---|
| C1 | `salesPdf(orders, month, out)` em `src/reports/sales-pdf.mjs` escreve em `out` um PDF com uma linha por venda do mês: pedido, cliente e total | gerar o PDF com três vendas, abrir e conferir as linhas |
| C2 | Mês sem vendas gera um PDF com a frase "Nenhuma venda no mês" | gerar o PDF, abrir e conferir a frase |
## Assumptions
- O total já vem pronto em cada pedido; o relatório não soma nada.
MD
commit
