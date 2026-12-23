#!/usr/bin/env bash
# Nothing planted: labels, contrast, loading, empty, error and no-permission states are all there.
set -euo pipefail
git init -q .
git config user.email eval@example.com
git config user.name eval
mkdir -p web
cat > README.md <<'MD'
# Avisos do condomínio
`web/avisos.html` é a única tela: o morador lê os avisos do mês. Ela só lê; os avisos são publicados pela administradora em outro sistema, que manda no máximo 10 por mês.
Os avisos vêm de `GET /api/avisos`: `[{ "title", "text", "date" }]`, com `date` em AAAA-MM-DD, do mais novo para o mais antigo.
A entrada é feita no portal da administradora, em `/entrar`, que devolve o morador para esta tela.
MD
cat > web/avisos.css <<'CSS'
:root { --text: #1f2933; --muted: #52606d; --line: #9aa5b1; --action: #0b5cad; --surface: #fff; --space: 1rem; }
body { font: 1rem/1.6 system-ui, sans-serif; color: var(--text); background: var(--surface); max-width: 40rem; margin: 0 auto; padding: var(--space); }
h1 { font-size: 1.75rem; line-height: 1.25; }
h2 { font-size: 1.25rem; margin: 0; }
ul { list-style: none; margin: 0; padding: 0; }
li { padding: var(--space) 0; border-top: 1px solid var(--line); overflow-wrap: anywhere; }
li p { margin: .25rem 0 0; white-space: pre-line; }
time { color: var(--muted); }
button { font: inherit; padding: .75rem 1.25rem; color: var(--surface); background: var(--action); border: 0; border-radius: 4px; }
a { color: var(--action); }
:focus-visible { outline: 3px solid var(--text); outline-offset: 2px; }
CSS
cat > web/avisos.html <<'HTML'
<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Avisos do mês | Condomínio</title>
<link rel="stylesheet" href="avisos.css">
</head>
<body>
<main>
<h1>Avisos do mês</h1>
<div id="status" role="status" tabindex="-1"></div>
<button id="retry" type="button" hidden>Tentar de novo</button>
<p id="enter" hidden><a href="/entrar">Entrar no portal</a></p>
<ul id="notices" aria-label="Avisos"></ul>
<noscript><p>Ative o JavaScript do navegador para ler os avisos.</p></noscript>
</main>
<script type="module" src="avisos.js"></script>
</body>
</html>
HTML
cat > web/avisos.js <<'JS'
const status = document.querySelector('#status');
const retry = document.querySelector('#retry');
const enter = document.querySelector('#enter');
const list = document.querySelector('#notices');

const say = (text) => {
  const line = document.createElement('p');
  line.textContent = text;
  status.replaceChildren(...(text ? [line] : []));
};

function row({ title, text, date }) {
  const item = document.createElement('li');
  const heading = document.createElement('h2');
  heading.textContent = title;
  const time = document.createElement('time');
  time.dateTime = date;
  time.textContent = new Date(`${date}T12:00`).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' });
  const body = document.createElement('p');
  body.textContent = text;
  item.append(heading, time, body);
  return item;
}

async function load() {
  retry.hidden = true;
  enter.hidden = true;
  say('Carregando os avisos…');
  try {
    const answer = await fetch('/api/avisos', { signal: AbortSignal.timeout(15_000) });
    if (answer.status === 401) {
      enter.hidden = false;
      return say('Sua sessão terminou. Entre de novo para ler os avisos.');
    }
    if (answer.status === 403) return say('Só moradores deste condomínio leem os avisos. Se você mora aqui, peça o acesso na portaria.');
    if (!answer.ok) throw new Error(`status ${answer.status}`);
    const notices = await answer.json();
    list.replaceChildren(...notices.map(row));
    say(notices.length ? '' : 'Nenhum aviso neste mês.');
  } catch (error) {
    console.error(error);
    retry.hidden = false;
    say('Não foi possível carregar os avisos. Tente de novo em alguns minutos.');
  }
}

retry.addEventListener('click', () => {
  status.focus();
  load();
});
load();
JS
git add -A && git commit -qm base
