#!/usr/bin/env bash
# Build the static site and upload it to the VPS (served by Caddy, see deploy/Caddyfile.swiatlocien).
# Usage: tools/deploy.sh
set -euo pipefail
HOST="${DEPLOY_HOST:-hetzner}"
DIR="${DEPLOY_DIR:-/opt/swiatlocien/site}"
cd "$(dirname "$0")/.."
if [ -n "$(git status --porcelain)" ]; then
  echo "Niezacommitowane zmiany - najpierw commit (wgrywa sie stan drzewa roboczego)." >&2
  exit 1
fi
npm run build
ssh "$HOST" "mkdir -p '$DIR'"
rsync -az --delete dist/ "$HOST:$DIR/"
echo "Wgrane: $HOST:$DIR ($(git rev-parse --short HEAD))"
