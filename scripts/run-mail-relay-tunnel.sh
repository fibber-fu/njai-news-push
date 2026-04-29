#!/bin/zsh

set -euo pipefail

PROJECT_DIR="/Users/fuborui1/Desktop/ai-news-morning"
URL_FILE="${PROJECT_DIR}/.generated/mail-relay-url.txt"
LOG_DIR="/Users/fuborui1/Library/Logs/neuraljunction-mail-relay"
TUNNEL_CMD="/opt/homebrew/bin/cloudflared"
WRANGLER_CONFIG="/Users/fuborui1/Library/Preferences/.wrangler/config/default.toml"
ACCOUNT_ID="41928ef7344c61099dcfdaa07a5d1c83"
TUNNEL_ID="1a2b85ad-f2ed-4248-b7f0-f74eb8b8be55"
PUBLIC_RELAY_URL="https://relay.njai.tech"
STATIC_TOKEN_FILE="/Users/fuborui1/Library/Application Support/ai-insights/mail-relay-tunnel-token.txt"

mkdir -p "${LOG_DIR}" "$(dirname "${URL_FILE}")"

unset CLOUDFLARE_API_TOKEN || true

tunnel_token=""
if [[ -f "${STATIC_TOKEN_FILE}" ]]; then
  tunnel_token="$(tr -d '\n\r' < "${STATIC_TOKEN_FILE}")"
fi

if [[ -z "${tunnel_token}" ]]; then
  oauth_token="$(python3 - <<'PY'
from pathlib import Path
import re
path = Path("/Users/fuborui1/Library/Preferences/.wrangler/config/default.toml")
text = path.read_text() if path.exists() else ""
match = re.search(r'^oauth_token = "([^"]+)"', text, re.M)
print(match.group(1) if match else "")
PY
)"

  if [[ -z "${oauth_token}" ]]; then
    print -u2 -- "Missing Wrangler OAuth token at ${WRANGLER_CONFIG}"
    exit 1
  fi

  tunnel_token="$(/usr/bin/curl -fsS \
    -H "Authorization: Bearer ${oauth_token}" \
    -H "Content-Type: application/json" \
    "https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/cfd_tunnel/${TUNNEL_ID}/token" | /usr/bin/python3 -c 'import json, sys; payload = json.load(sys.stdin); print(payload.get("result", "") if payload.get("success") else "")'
  )"
fi

if [[ -z "${tunnel_token}" ]]; then
  print -u2 -- "Failed to fetch named tunnel token for ${TUNNEL_ID}"
  exit 1
fi

print -r -- "${PUBLIC_RELAY_URL}" > "${URL_FILE}"
exec "${TUNNEL_CMD}" tunnel \
  --no-autoupdate \
  --protocol http2 \
  --url http://127.0.0.1:8787 \
  run \
  --token "${tunnel_token}" \
  "${TUNNEL_ID}"
