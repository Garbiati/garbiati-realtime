#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
root=$PWD
tmp=$(mktemp -d)
project="garbiati-test-$(basename "$tmp" | tr '[:upper:]' '[:lower:]' | tr -cd 'a-z0-9')"
watch_pid=''
# Only remove containers and volumes belonging to the disposable test project.
cleanup() {
  if [ -n "$watch_pid" ]; then kill "$watch_pid" 2>/dev/null || true; wait "$watch_pid" 2>/dev/null || true; fi
  if [ -f "$tmp/compose.yaml" ]; then
    docker compose --project-directory "$tmp" -p "$project" down -v >/dev/null 2>&1 || true
  fi
  rm -rf "$tmp"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
docker info >/dev/null
# Copy only application inputs. No working-tree secrets or test results.
for path in .dockerignore Dockerfile compose.yaml package.json package-lock.json tsconfig.json build.mjs auth.ts db.ts server.ts setup.ts app backend shared sql; do
  cp -R "$root/$path" "$tmp/"
done
docker compose --project-directory "$tmp" -p "$project" up --build --wait
mkdir -p "$root/test-results"
TEST_RESULTS="$root/test-results" node test/e2e.mjs --signup-only
# A git pull updates these same project paths. Change a disposable asset to
# prove Watch built a new app container and left the database container alone.
old_app=$(docker compose --project-directory "$tmp" -p "$project" ps -q app)
old_db=$(docker compose --project-directory "$tmp" -p "$project" ps -q db)
test -n "$old_app"
test -n "$old_db"
watch_log="$root/test-results/compose-watch.log"
docker compose --progress plain --project-directory "$tmp" -p "$project" watch --no-up app > "$watch_log" 2>&1 &
watch_pid=$!
i=0
until grep -qiE 'watch enabled|watching' "$watch_log"; do
  i=$((i+1))
  if [ "$i" -ge 40 ] || ! kill -0 "$watch_pid" 2>/dev/null; then cat "$watch_log"; exit 1; fi
  sleep .5
done
printf '\n/* watch-rebuild-proof */\n' >> "$tmp/app/public/styles.css"
i=0
until curl -fsS --max-time 2 http://localhost:4173/styles.css 2>/dev/null | grep -q watch-rebuild-proof; do
  i=$((i+1))
  if [ "$i" -ge 120 ] || ! kill -0 "$watch_pid" 2>/dev/null; then cat "$watch_log"; exit 1; fi
  sleep 1
done
new_app=$(docker compose --project-directory "$tmp" -p "$project" ps -q app)
test -n "$new_app"
test "$new_app" != "$old_app"
test "$(docker compose --project-directory "$tmp" -p "$project" ps -q db)" = "$old_db"
printf 'PASS Compose Watch rebuilt only the app and served the changed file\n'
kill "$watch_pid" 2>/dev/null || true
wait "$watch_pid" 2>/dev/null || true
watch_pid=''

# Create fixtures only in this disposable project, never in a manual deployment.
mkdir -m 700 "$tmp/.local"
docker compose --project-directory "$tmp" -p "$project" run --rm --no-deps \
  -e SEED_TEST_ACCOUNTS=1 -e DEMO_CREDENTIALS=/tmp/fixture/demo-accounts.json \
  -v "$tmp/.local:/tmp/fixture" app sh -ec \
  'export PGPASSWORD="$(cat /run/demo-secret/password)"; node setup.ts; chown "$1" "$DEMO_CREDENTIALS"' sh "$(id -u):$(id -g)"
docker compose --project-directory "$tmp" -p "$project" restart app
i=0; until curl -fsS http://localhost:4173/api/health >/dev/null 2>&1; do
  i=$((i+1)); [ "$i" -lt 40 ] || exit 1; sleep .5
done
curl -fsS http://localhost:4173/api/health
mkdir -p "$root/test-results"
DEMO_CREDENTIALS="$tmp/.local/demo-accounts.json" TEST_RESULTS="$root/test-results" npm run test:e2e
