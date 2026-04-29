#!/bin/zsh

set -euo pipefail

URL_FILE="/Users/fuborui1/Desktop/ai-news-morning/.generated/quick-tunnel-url.txt"
LOG_DIR="/Users/fuborui1/Library/Logs/ai-insights-cloudflare"
TUNNEL_CMD="/opt/homebrew/bin/cloudflared"

mkdir -p "${LOG_DIR}" "$(dirname "${URL_FILE}")"

${TUNNEL_CMD} tunnel --url http://127.0.0.1:6001 --no-autoupdate 2>&1 | while IFS= read -r line; do
  print -r -- "${line}"
  url="$(print -r -- "${line}" | grep -Eo 'https://[A-Za-z0-9.-]+\.trycloudflare\.com' || true)"
  if [[ -n "${url}" ]]; then
    print -r -- "${url}" > "${URL_FILE}"
  fi
done
