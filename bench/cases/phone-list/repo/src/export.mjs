const cell = (value) => `"${String(value).replaceAll('"', '""')}"`;

export function exportCsv(store) {
  const rows = store.all().map(({ id, name, phone }) => [id, name, phone]);
  return [['codigo', 'nome', 'telefone'], ...rows].map((row) => row.map(cell).join(';')).join('\n') + '\n';
}
