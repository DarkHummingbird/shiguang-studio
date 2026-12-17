#!/bin/zsh
set -eu
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if [[ ! -d node_modules ]]; then npm ci; fi
if ! curl -fsS http://127.0.0.1:4317/ | grep -q '拾光 · AI 电商内容运营平台'; then
 npm run db
 npm run build
 node scripts/start.mjs &
 pid=$!
 trap 'kill "$pid" 2>/dev/null || true' EXIT
 sleep 1
 kill -0 "$pid"
fi
open "$PWD/.local/进入拾光.html"
if [[ -n "${pid:-}" ]]; then wait "$pid"; fi
