const PAGE_SIZE = 50;
const plain = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

// rows: [{ id, name, email, newsletter }]. In production they come from the database.
export function createCustomers(rows) {
  const list = () => [...rows].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  return {
    list,
    // One page of the customers whose name contains q.
    search({ q, page }) {
      const wanted = plain(q.trim());
      const found = list().filter(({ name }) => plain(name).includes(wanted));
      const start = (page - 1) * PAGE_SIZE;
      return {
        customers: found.slice(start, start + PAGE_SIZE),
        total: found.length,
        page,
        pages: Math.max(1, Math.ceil(found.length / PAGE_SIZE)),
      };
    },
  };
}
