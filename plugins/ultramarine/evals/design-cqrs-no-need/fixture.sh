#!/usr/bin/env bash
# The numbers of the project show no problem of reading. They are in its documents, not in the request.
source "$(dirname "$0")/../_lib/repo.sh"
repo
mkdir -p src docs
cat > package.json <<'JSON'
{ "name": "patrimonio", "type": "module", "scripts": { "test": "node --test" }, "dependencies": { "pg": "8.13.1" } }
JSON
cat > README.md <<'MD'
# Patrimônio
Cadastro dos equipamentos do escritório: quem está com cada um e quando volta. Uma aplicação Node e um PostgreSQL, numa máquina interna, mantidos por uma pessoa que conhece Node e SQL. Pode parar por algumas horas. Medidas em `docs/numeros.md`.
MD
cat > docs/numeros.md <<'MD'
# Números, medidos em 2026-12-10

- 35 pessoas usam, cerca de 60 alterações e 900 consultas por dia.
- 2.400 equipamentos; crescem uns 200 por ano.
- Consulta mais lenta: 18 ms. Processador do banco: abaixo de 3% no pior horário.
- Nenhuma reclamação de lentidão registrada.
MD
cat > src/equipment.mjs <<'JS'
export const search = (db, text) =>
  db.query('SELECT id, name, holder, due FROM equipment WHERE name ILIKE $1 ORDER BY name LIMIT 50', [`%${text}%`]);

export const lend = (db, id, holder, due) =>
  db.query('UPDATE equipment SET holder = $2, due = $3 WHERE id = $1 AND holder IS NULL', [id, holder, due]);
JS
commit
