// The home page, ready from the server: the two views are links, and nothing in the browser needs JavaScript.
const VIEWS = [
  { key: 'novos', name: 'Para novos assinantes', has: ({ newSubscribersOnly }) => newSubscribersOnly },
  { key: 'todas', name: 'Todas as promoções', has: () => true },
];

const escape = (text) => String(text).replace(/[&<>"']/g, (letter) => `&#${letter.charCodeAt(0)};`);

const layout = (content) => `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Promoções do clube de livros</title>
<link rel="stylesheet" href="/style.css">
</head>
<body>
<main>
<h1>Promoções do clube</h1>
${content}
</main>
</body>
</html>`;

const card = ({ id, title, description, image, termsLabel, joinLabel }) => `<li>
<img src="${escape(image)}" alt="" width="320" height="180" loading="lazy">
<h2>${escape(title)}</h2>
<p>${escape(description)}</p>
<a class="join" href="/assinar?promocao=${encodeURIComponent(id)}">${escape(joinLabel)}</a>
<a class="terms" href="/regulamento/${encodeURIComponent(id)}">${escape(termsLabel)}</a>
</li>`;

export function promotionsPage(promotions, key) {
  const view = VIEWS.find((one) => one.key === key) ?? VIEWS[0];
  const shown = promotions.filter(view.has).toSorted((a, b) => a.position - b.position);
  const links = VIEWS.map((one) => `<a href="/?ver=${one.key}"${one === view ? ' aria-current="page"' : ''}>${one.name}</a>`);
  return layout(`<nav aria-label="Promoções">${links.join('\n')}</nav>
${shown.length ? `<ul>${shown.map(card).join('\n')}</ul>` : '<p>Nenhuma promoção por aqui nesta semana.</p>'}`);
}

export const failurePage = () => layout('<p>Não conseguimos mostrar as promoções agora. Tente de novo daqui a pouco.</p>');
