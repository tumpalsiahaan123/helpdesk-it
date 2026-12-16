#!/usr/bin/env bash
# Generates docs/screenshots/*.png from the running app (docker compose up first).
# Uses the official Puppeteer image, so nothing needs to be installed on the server.
set -euo pipefail
cd "$(dirname "$0")/.."

mkdir -p docs/screenshots
chmod 777 docs/screenshots   # the container runs as user "pptruser"

docker run --rm --init --network host \
  -e APP_URL="${APP_URL:-http://127.0.0.1:${WEB_PORT:-8088}}" \
  -e OUT_DIR=/out \
  -v "$PWD/docs/screenshots:/out" \
  -v "$PWD/scripts/screenshots.js:/home/pptruser/screenshots.js:ro" \
  ghcr.io/puppeteer/puppeteer:latest \
  node /home/pptruser/screenshots.js

chmod 755 docs/screenshots
ls -la docs/screenshots
