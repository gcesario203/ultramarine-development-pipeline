// In-memory version of the notices table. Production uses a database with the same functions,
// and columns can be added.
export function createNotices() {
  const rows = [];
  return {
    async insert(fields) {
      const row = { id: rows.length + 1, ...fields };
      rows.push(row);
      return { ...row };
    },
    // Rows in the order they were created.
    async list(status) {
      return rows.filter((row) => !status || row.status === status).map((row) => ({ ...row }));
    },
    // Changes only the given fields.
    async update(id, fields) {
      Object.assign(rows.find((row) => row.id === id), fields);
    },
  };
}
