#!/bin/zsh

set -euo pipefail

PROJECT_DIR="/Users/fuborui1/Desktop/ai-news-morning"
PUBLIC_SITE="${NEURAL_JUNCTION_PUBLIC_SITE:-https://njai.tech}"
PUBLIC_API="${NEURAL_JUNCTION_PUBLIC_API:-https://api.njai.tech}"

cd "${PROJECT_DIR}"
node ./scripts/sync-ai-insights-routes.mjs
node ./scripts/validate-content.mjs
./scripts/deploy-pages.sh
node ./scripts/smoke-public.mjs "${PUBLIC_SITE}" "${PUBLIC_API}"
