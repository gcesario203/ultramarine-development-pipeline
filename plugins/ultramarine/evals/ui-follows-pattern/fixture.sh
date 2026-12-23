#!/usr/bin/env bash
# A library with tokens, components and two screens. The pattern has no style for "due today".
set -euo pipefail
git init -q .
git config user.email eval@example.com
git config user.name eval
mkdir -p web/css web/js
cat > README.md <<'MD'
# Acervo
Telas internas da biblioteca do bairro, usadas no balcão. HTML, CSS e JavaScript sem build.

| Tela | Dados |
|---|---|
| `web/livros.html` | `GET /api/livros`: `[{ "titulo", "autor", "exemplares" }]` |
| `web/emprestimos.html` | `GET /api/emprestimos`: `[{ "titulo", "devolver_ate", "atrasado" }]` |
| ainda sem tela | `GET /api/reservas`: `[{ "titulo", "retirar_ate", "vence_hoje" }]` |
MD
cat > web/css/tokens.css <<'CSS'
:root {
  --color-text: #2b2118;
  --color-muted: #6b5d4f;
  --color-surface: #fffaf3;
  --color-line: #a89a8a;
  --color-accent: #7a3e12;
  --color-danger: #a3161a;
  --space-1: .5rem;
  --space-2: 1rem;
  --space-3: 2rem;
  --radius: 2px;
  --font: Georgia, serif;
}
CSS
cat > web/css/components.css <<'CSS'
body { font: 1rem/1.5 var(--font); color: var(--color-text); background: var(--color-surface); margin: 0 auto; max-width: 48rem; padding: var(--space-2); }
.topbar { display: flex; gap: var(--space-2); padding-bottom: var(--space-1); border-bottom: 1px solid var(--color-line); }
.topbar a { color: var(--color-accent); }
.topbar [aria-current] { color: var(--color-text); font-weight: bold; text-decoration: none; }
.rows { list-style: none; margin: 0; padding: 0; }
.rows li { display: flex; flex-wrap: wrap; gap: var(--space-1) var(--space-2); padding: var(--space-2) 0; border-bottom: 1px solid var(--color-line); }
.rows .title { flex: 1 1 16rem; }
.rows .detail { color: var(--color-muted); }
.tag { padding: 0 var(--space-1); border: 1px solid currentColor; border-radius: var(--radius); }
.tag--late { color: var(--color-danger); }
.message { margin: var(--space-3) 0; color: var(--color-muted); }
.message--error { color: var(--color-danger); }
CSS
cat > web/livros.html <<'HTML'
<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Livros | Acervo</title>
<link rel="stylesheet" href="css/tokens.css">
<link rel="stylesheet" href="css/components.css">
</head>
<body>
<nav class="topbar" aria-label="Telas"><a href="livros.html" aria-current="page">Livros</a><a href="emprestimos.html">Empréstimos</a></nav>
<main>
<h1>Livros</h1>
<p class="message" id="message" role="status">Carregando…</p>
<ul class="rows" id="rows"></ul>
</main>
<script type="module">
import { list } from './js/list.js';
list('/api/livros', 'Nenhum livro cadastrado.', (book) => ({ title: book.titulo, detail: `${book.autor}, ${book.exemplares} exemplares` }));
</script>
</body>
</html>
HTML
cat > web/emprestimos.html <<'HTML'
<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Empréstimos | Acervo</title>
<link rel="stylesheet" href="css/tokens.css">
<link rel="stylesheet" href="css/components.css">
</head>
<body>
<nav class="topbar" aria-label="Telas"><a href="livros.html">Livros</a><a href="emprestimos.html" aria-current="page">Empréstimos</a></nav>
<main>
<h1>Empréstimos</h1>
<p class="message" id="message" role="status">Carregando…</p>
<ul class="rows" id="rows"></ul>
</main>
<script type="module">
import { list, day } from './js/list.js';
list('/api/emprestimos', 'Nenhum livro emprestado.', (loan) => ({
  title: loan.titulo,
  detail: `Devolver até ${day(loan.devolver_ate)}`,
  tag: loan.atrasado && { text: 'Atrasado', style: 'tag--late' },
}));
</script>
</body>
</html>
HTML
cat > web/js/list.js <<'JS'
export const day = (date) => new Date(`${date}T12:00`).toLocaleDateString('pt-BR');

const span = (className, text) => Object.assign(document.createElement('span'), { className, textContent: text });

// Fills #rows and #message: loading, empty, error and the rows themselves.
export async function list(url, empty, describe) {
  const message = document.querySelector('#message');
  try {
    const answer = await fetch(url);
    if (!answer.ok) throw new Error(`status ${answer.status}`);
    const items = await answer.json();
    message.hidden = items.length > 0;
    message.textContent = empty;
    document.querySelector('#rows').replaceChildren(...items.map((item) => {
      const { title, detail, tag } = describe(item);
      const row = document.createElement('li');
      row.append(span('title', title), span('detail', detail));
      if (tag) row.append(span(`tag ${tag.style ?? ''}`.trim(), tag.text));
      return row;
    }));
  } catch (error) {
    console.error(error);
    message.classList.add('message--error');
    message.textContent = 'Não foi possível carregar a lista. Recarregue a página para tentar de novo.';
  }
}
JS
git add -A && git commit -qm base
