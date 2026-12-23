#!/usr/bin/env bash
# A project that is only an idea.
set -euo pipefail
git init -q .
git config user.email eval@example.com
git config user.name eval
cat > README.md <<'MD'
# Salas
Ideia: reservar as salas de reunião do escritório. Ainda não há código.
MD
git add -A && git commit -qm base
