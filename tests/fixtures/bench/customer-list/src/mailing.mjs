// getJson(path) reads a route of the customers API.
export async function mailingCsv(getJson) {
  const customers = [];
  for (let page = 1, pages = 1; page <= pages; page++) {
    const answer = await getJson(`/api/customers?page=${page}`);
    customers.push(...answer.customers);
    pages = answer.pages;
  }
  const rows = customers
    .filter(({ newsletter }) => newsletter)
    .map(({ name, email }) => `${name};${email}`);
  return ['nome;email', ...rows].join('\n') + '\n';
}
