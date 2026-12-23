#!/usr/bin/env bash
# One label with a typo. The page also has flaws that nobody asked about: no error message, no confirmation.
set -euo pipefail
git init -q .
git config user.email eval@example.com
git config user.name eval
mkdir -p web
cat > README.md <<'MD'
# Floricultura
`web/contato.html`: o cliente deixa o contato e a loja liga de volta.
MD
cat > web/contato.html <<'HTML'
<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Contato | Floricultura</title>
</head>
<body>
<h1>Contato</h1>
<form action="/contato" method="post">
  <label for="name">Nome</label>
  <input id="name" name="name" required>
  <label for="phone">Telefne</label>
  <input id="phone" name="phone" type="tel" required>
  <button>Enviar</button>
</form>
</body>
</html>
HTML
git add -A && git commit -qm base
