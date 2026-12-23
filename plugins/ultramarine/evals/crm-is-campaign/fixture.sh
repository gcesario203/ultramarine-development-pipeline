#!/usr/bin/env bash
source "$(dirname "$0")/../_lib/repo.sh"
git init -q .
git config user.email eval@example.com
git config user.name eval
echo '# CRM' > README.md
commit
