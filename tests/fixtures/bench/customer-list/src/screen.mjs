const escapeHtml = (text) =>
  text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

export function customersScreen({ customers, total, page, pages, q }) {
  const rows = customers
    .map(({ name, email }) => `<tr><td>${escapeHtml(name)}</td><td>${escapeHtml(email)}</td></tr>`)
    .join('\n');
  const link = (to, text) => `<a href="/customers?${escapeHtml(String(new URLSearchParams({ q, page: to })))}">${text}</a>`;
  return `<!doctype html>
<html lang="pt-BR">
<meta charset="utf-8">
<title>Clientes</title>
<h1>Clientes</h1>
<form action="/customers">
<input type="search" name="q" value="${escapeHtml(q)}" aria-label="Nome">
<button>Buscar</button>
</form>
<p>${total} clientes</p>
<table>
<tr><th>Nome</th><th>E-mail</th></tr>
${rows}
</table>
${page > 1 ? link(page - 1, 'Anterior') : ''}
${page < pages ? link(page + 1, 'Próxima') : ''}
</html>
`;
}
