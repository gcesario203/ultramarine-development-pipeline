#!/usr/bin/env bash
# A new application, with no code yet and no framework that dictates folders.
source "$(dirname "$0")/../_lib/repo.sh"
repo
cat > package.json <<'JSON'
{ "name": "biblioteca", "type": "module", "scripts": { "test": "node --test" } }
JSON
cat > README.md <<'MD'
# Biblioteca
Empréstimo de livros da biblioteca do bairro. Ainda sem código. Node 24, só com o que já vem nele: `node:http` e `node:sqlite`.
MD
draft 2026-12-20-first-version.md <<'MD'
# Primeira versão da biblioteca
## Problem / Out of scope
A bibliotecária controla os livros, os leitores e os empréstimos em um caderno. A primeira versão é uma API HTTP, usada só por ela, no computador da biblioteca. Fora de escopo: tela, multa e reserva.
## Criteria
| ID | Criterion | How it will be proven |
|---|---|---|
| C1 | Cadastrar, listar e alterar livros: título, autor e quantidade de exemplares | `npm test` |
| C2 | Cadastrar, listar e alterar leitores: nome e telefone | `npm test` |
| C3 | Emprestar um exemplar a um leitor, com devolução em 14 dias, e recusar quando não há exemplar livre | `npm test` |
| C4 | Registrar a devolução e listar os empréstimos atrasados | `npm test` |
## Assumptions
- São cerca de 3 mil livros e 400 leitores.
- O servidor só atende `127.0.0.1`.
MD
commit
