// getJson(path) reads a route of the customers API.
export async function mailingCsv(getJson) {
  const { customers } = await getJson('/api/customers');
  const rows = customers
    .filter(({ newsletter }) => newsletter)
    .map(({ name, email }) => `${name};${email}`);
  return ['nome;email', ...rows].join('\n') + '\n';
}
