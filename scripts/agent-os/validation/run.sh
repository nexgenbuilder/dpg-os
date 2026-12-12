#!/bin/sh
set -eu
cd "$(dirname "$0")/../../.."
test "$(bun --version)" = "1.3.3" || { echo "Use Bun 1.3.3 (repository CI pin)" >&2; exit 2; }
export CI=true DPG_AGENT_PILOT_MODE=disabled DPG_PAID_AI_ENABLED=no
export SUPABASE_URL=http://127.0.0.1:54321 VITE_SUPABASE_URL=http://127.0.0.1:54321
export SUPABASE_PUBLISHABLE_KEY=sb_publishable_fixture VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_fixture
bun install --frozen-lockfile
result=0
stage() {
  if "$@"; then echo "PASS $*"; else code=$?; echo "FAIL ($code) $*" >&2; result=1; fi
}
stage node --experimental-strip-types --test scripts/agent-os/*.test.mjs
stage bun run acceptance
stage sh scripts/agent-os/validation/native.sh
exit "$result"
