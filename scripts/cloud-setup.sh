#!/bin/bash
# Installs dependencies at the start of a Claude Code cloud session, which
# begins from a fresh clone. Run by the SessionStart hook in
# .claude/settings.json. Does nothing on anyone's own computer.
[ "${CLAUDE_CODE_REMOTE:-}" = "true" ] || exit 0
cd "${CLAUDE_PROJECT_DIR:-.}" || exit 1

# npm writes this file last, so it is older than the lockfile when stale.
if [ ! node_modules/.package-lock.json -nt package-lock.json ]; then
  log="${TMPDIR:-/tmp}/wanwun-npm-ci.log"
  if npm ci --no-audit --no-fund > "$log" 2>&1; then
    echo "Dependencies installed."
  else
    echo "npm ci failed; full log in $log. Last lines:"
    tail -n 15 "$log"
  fi
fi

for name in EXPO_PUBLIC_SUPABASE_URL EXPO_PUBLIC_SUPABASE_ANON_KEY; do
  [ -n "${!name:-}" ] || echo "Missing $name: add it to the cloud environment's variables."
done
exit 0
