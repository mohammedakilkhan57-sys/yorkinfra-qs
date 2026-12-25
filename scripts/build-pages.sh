#!/usr/bin/env bash
# Build the static GitHub Pages export into out/.
# The Gemini parse-schedule route handler (POST) cannot exist in a static
# export, so it is stashed for the duration of the Pages build and restored
# afterwards. It remains available in local dev / server deployments.
set -euo pipefail
cd "$(dirname "$0")/.."
STASH=""
cleanup() {
  if [ -n "$STASH" ] && [ -d "$STASH" ]; then
    mkdir -p src/app
    mv "$STASH" src/app/api
  fi
}
trap cleanup EXIT
if [ -d src/app/api ]; then
  STASH="$(mktemp -d)/api"
  mv src/app/api "$STASH"
fi
GITHUB_PAGES=true npx next build
test -f out/index.html
echo "Static export ready: out/index.html (basePath /yorkinfra-qs)"
