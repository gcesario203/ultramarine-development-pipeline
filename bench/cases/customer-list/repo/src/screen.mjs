const escapeHtml = (text) =>
  text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

export function customersScreen({ customers }) {
  const rows = customers
    .map(({ name, email }) => `<tr><td>${escapeHtml(name)}</td><td>${escapeHtml(email)}</td></tr>`)
    .join('\n');
  return `<!doctype html>
<html lang="pt-BR">
<meta charset="utf-8">
<title>Clientes</title>
<h1>Clientes</h1>
<p>${customers.length} clientes</p>
<table>
<tr><th>Nome</th><th>E-mail</th></tr>
${rows}
</table>
</html>
`;
}
