#!/bin/zsh

set -euo pipefail

PROJECT_DIR="/Users/fuborui1/Desktop/ai-news-morning/cloudflare/auth-api"

unset CLOUDFLARE_API_TOKEN || true

cd "${PROJECT_DIR}"
npx wrangler deploy
