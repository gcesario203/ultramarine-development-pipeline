#!/usr/bin/env bash
source "$(dirname "$0")/../_lib/repo.sh"
shop; map
mkdir -p src/auth
cat > src/auth/session.mjs <<'JS'
const ONE_HOUR = 60 * 60 * 1000;
export const sessionExpired = (session, now = Date.now()) => now - session.startedAt > ONE_HOUR;
JS
commit
