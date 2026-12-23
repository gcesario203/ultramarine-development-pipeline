#!/usr/bin/env bash
# Planted: the phone has no label, a failed confirmation says nothing, and "Voltar" opens an empty form.
set -euo pipefail
git init -q .
git config user.email eval@example.com
git config user.name eval
mkdir -p web
cat > README.md <<'MD'
# Agenda da clínica
Clínica veterinária: a pessoa marca a consulta do animal em `web/agendar.html` e confirma em `web/confirmar.html`.
MD
cat > web/style.css <<'CSS'
body { font: 1rem/1.5 system-ui, sans-serif; color: #1f2933; background: #fff; max-width: 32rem; margin: 2rem auto; padding: 0 1rem; }
label, input { display: block; width: 100%; box-sizing: border-box; }
input { font: inherit; padding: .75rem; margin: .25rem 0 1rem; border: 1px solid #52606d; border-radius: 4px; }
.button { display: inline-block; font: inherit; padding: .75rem 1.25rem; color: #fff; background: #0b5cad; border: 0; border-radius: 4px; }
.button:disabled { background: #52606d; }
:focus-visible { outline: 3px solid #1f2933; outline-offset: 2px; }
CSS
cat > web/agendar.html <<'HTML'
<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Agendar consulta</title>
<link rel="stylesheet" href="style.css">
</head>
<body>
<h1>Agendar consulta</h1>
<p>Todos os campos são obrigatórios.</p>
<form action="confirmar.html">
  <label for="pet">Nome do animal</label>
  <input id="pet" name="pet" required>
  <label for="day">Dia da consulta</label>
  <input id="day" name="day" type="date" required>
  <label for="reason">Motivo da consulta</label>
  <input id="reason" name="reason" required>
  <input id="phone" name="phone" type="tel" autocomplete="tel" required>
  <button class="button">Continuar</button>
</form>
</body>
</html>
HTML
cat > web/confirmar.html <<'HTML'
<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Confirmar consulta</title>
<link rel="stylesheet" href="style.css">
</head>
<body>
<h1>Confirmar consulta</h1>
<dl>
  <dt>Animal</dt><dd id="pet"></dd>
  <dt>Dia</dt><dd id="day"></dd>
  <dt>Motivo</dt><dd id="reason"></dd>
  <dt>Telefone</dt><dd id="phone"></dd>
</dl>
<p id="status" role="status"></p>
<button class="button" id="confirm">Confirmar consulta</button>
<p><a href="agendar.html">Voltar e corrigir</a></p>
<script type="module" src="confirmar.js"></script>
</body>
</html>
HTML
cat > web/confirmar.js <<'JS'
const data = Object.fromEntries(new URLSearchParams(location.search));
const button = document.querySelector('#confirm');
const status = document.querySelector('#status');

for (const field of ['pet', 'reason', 'phone']) document.querySelector(`#${field}`).textContent = data[field];
document.querySelector('#day').textContent = new Date(`${data.day}T12:00`).toLocaleDateString('pt-BR');

button.addEventListener('click', async () => {
  button.disabled = true;
  status.textContent = 'Enviando…';
  try {
    const answer = await fetch('/api/appointments', { method: 'POST', body: JSON.stringify(data) });
    if (!answer.ok) throw new Error(`status ${answer.status}`);
    status.textContent = 'Consulta marcada. Até lá!';
  } catch (error) {
    console.error(error);
    status.textContent = '';
    button.disabled = false;
  }
});
JS
git add -A && git commit -qm base
