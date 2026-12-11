#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
root=$PWD
tmp=$(mktemp -d)
project="garbiati-test-$(basename "$tmp" | tr '[:upper:]' '[:lower:]' | tr -cd 'a-z0-9')"
# Only remove containers and volumes belonging to the disposable test project.
cleanup() {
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
curl -fsS http://localhost:4173/api/health
mkdir -p "$root/test-results"
DEMO_CREDENTIALS="$tmp/.local/demo-accounts.json" TEST_RESULTS="$root/test-results" npm run test:e2e
