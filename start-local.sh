#!/bin/sh
set -eu
cd "$(dirname "$0")"
umask 077
mkdir -p .local
docker compose up --build --wait
curl -fsS http://localhost:4173/api/health
printf '\nOpen: http://localhost:4173\nDemo credentials: %s/.local/demo-accounts.json\n' "$PWD"
