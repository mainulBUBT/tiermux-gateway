#!/bin/sh
# Double-click this to set up TierMux Gateway.
cd "$(dirname "$0")" || exit 1

if ! command -v node >/dev/null 2>&1; then
  echo ""
  echo "  Node is not installed."
  echo "  Get it from https://nodejs.org/en/download (version 22.5 or newer),"
  echo "  then double-click this file again."
  echo ""
  read -r _ 2>/dev/null
  exit 1
fi

# node_modules is not in the download: it is 240 MB of platform-specific files
# that npm rebuilds correctly in a few seconds.
if [ ! -d node_modules ]; then
  echo "  Installing dependencies (first run only)..."
  npm ci --silent --no-audit --no-fund || npm install --silent --no-audit --no-fund
fi

node setup.mjs
