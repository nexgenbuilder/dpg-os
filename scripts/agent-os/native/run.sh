#!/bin/sh
set -eu
umask 077
pgbin=${PGBIN:-$(pg_config --bindir)}
FIXTURE_DIR=$(mktemp -d)
export FIXTURE_DIR
trap 'rm -rf "$FIXTURE_DIR"' EXIT
"$pgbin/initdb" -D "$FIXTURE_DIR/data" -U postgres --auth-local=trust --auth-host=reject --no-locale >/dev/null
"$pgbin/pg_ctl" -D "$FIXTURE_DIR/data" -o "-p 35439 -h '' -k $FIXTURE_DIR" -l "$FIXTURE_DIR/log" -w start
trap '"$pgbin/pg_ctl" -D "$FIXTURE_DIR/data" -m fast -w stop; rm -rf "$FIXTURE_DIR"' EXIT
node scripts/agent-os/native/check.mjs
bun scripts/agent-os/native/oauth.mjs
