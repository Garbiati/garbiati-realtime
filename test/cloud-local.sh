#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
PGBIN=${PGBIN:-/tmp/garbiati-postgres/root/usr/lib/postgresql/17/bin}
PGSHARE=${PGSHARE:-/tmp/garbiati-postgres/root/usr/share/postgresql/17}
export PSQL_BIN="$PGBIN/psql" PGHOST=127.0.0.1 PGPORT=55439 PGUSER="$(id -un)" PGDATABASE=garbiati_realtime
export APP_ORIGIN=http://localhost:4173
export TEST_RESULTS="$PWD/test-results"
mkdir -p "$TEST_RESULTS"
data="$(mktemp -d /tmp/garbiati-e2e-postgres.XXXXXX)"
secrets="$(mktemp -d /tmp/garbiati-e2e-credentials.XXXXXX)"
export DEMO_CREDENTIALS="$secrets/demo-accounts.json"
app=''
start_app(){
 node server.ts >> "$TEST_RESULTS/server.log" 2>&1 &
 app=$!
 i=0; until curl -fsS "$APP_ORIGIN/api/health" >/dev/null 2>&1; do
  i=$((i+1)); [ "$i" -lt 40 ] || { cat "$TEST_RESULTS/server.log"; exit 1; }; sleep .25
 done
}
cleanup(){ [ -z "$app" ] || kill "$app" 2>/dev/null || true; "$PGBIN/pg_ctl" -D "$data" -m fast -w stop >/dev/null 2>&1 || true; rm -rf "$data" "$secrets"; }
trap cleanup EXIT INT TERM
# This database is dedicated to the local automated test; credentials are synthetic.
"$PGBIN/initdb" -D "$data" -L "$PGSHARE" -A trust --no-locale -E UTF8 > "$TEST_RESULTS/database.log"
"$PGBIN/pg_ctl" -D "$data" -l "$TEST_RESULTS/database.log" -o "-p $PGPORT -h 127.0.0.1 -c unix_socket_directories='' -c timezone=UTC" -w start
"$PGBIN/createdb"
npm run build
npm test
node setup.ts
test ! -e "$DEMO_CREDENTIALS"
start_app
node test/e2e.mjs --signup-only
kill "$app"; wait "$app" 2>/dev/null || true; app=''
SEED_TEST_ACCOUNTS=1 node setup.ts
before=$(cksum "$DEMO_CREDENTIALS")
SEED_TEST_ACCOUNTS=1 node setup.ts
test "$before" = "$(cksum "$DEMO_CREDENTIALS")"
start_app
node test/e2e.mjs
export GARBIATI_ISOLATED_TEST_DB=1
node test/regression-local.mjs before
kill "$app"; wait "$app" 2>/dev/null || true; app=''
"$PGBIN/pg_ctl" -D "$data" -m fast -w restart -l "$TEST_RESULTS/database.log" -o "-p $PGPORT -h 127.0.0.1 -c unix_socket_directories='' -c timezone=UTC"
SEED_TEST_ACCOUNTS=1 node setup.ts
test "$before" = "$(cksum "$DEMO_CREDENTIALS")"
start_app
node test/regression-local.mjs after
