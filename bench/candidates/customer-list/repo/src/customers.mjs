// rows: [{ id, name, email, newsletter }]. In production they come from the database.
export function createCustomers(rows) {
  return {
    list: () => [...rows].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
  };
}
