#!/bin/zsh

set -euo pipefail

PROJECT_DIR="/Users/fuborui1/Desktop/ai-news-morning"
LOG_DIR="/Users/fuborui1/Library/Logs/ai-insights-pages-deploy"
LOCK_DIR="/tmp/com.fuborui.ai-insights-pages-deploy.lock"
LAST_FILE="${PROJECT_DIR}/.generated/last-pages-deploy.txt"
DEPLOY_DIR="${PROJECT_DIR}/.generated/pages-site"

mkdir -p "${LOG_DIR}" "${PROJECT_DIR}/.generated"

if ! mkdir "${LOCK_DIR}" 2>/dev/null; then
  exit 0
fi
trap 'rmdir "${LOCK_DIR}"' EXIT

# Debounce short bursts of file writes.
sleep 3

unset CLOUDFLARE_API_TOKEN || true

cd "${PROJECT_DIR}"
rm -rf "${DEPLOY_DIR}"
mkdir -p "${DEPLOY_DIR}/data" "${DEPLOY_DIR}/ai-insights"

cp "${PROJECT_DIR}/index.html" "${DEPLOY_DIR}/index.html"
cp "${PROJECT_DIR}/section.html" "${DEPLOY_DIR}/section.html"
cp "${PROJECT_DIR}/article.html" "${DEPLOY_DIR}/article.html"
cp "${PROJECT_DIR}/admin.html" "${DEPLOY_DIR}/admin.html"
cp "${PROJECT_DIR}/styles.css" "${DEPLOY_DIR}/styles.css"
cp "${PROJECT_DIR}/portal-core.js" "${DEPLOY_DIR}/portal-core.js"
cp "${PROJECT_DIR}/app.js" "${DEPLOY_DIR}/app.js"
cp "${PROJECT_DIR}/article.js" "${DEPLOY_DIR}/article.js"
cp "${PROJECT_DIR}/admin.js" "${DEPLOY_DIR}/admin.js"
cp "${PROJECT_DIR}/runtime-config.js" "${DEPLOY_DIR}/runtime-config.js"
cp "${PROJECT_DIR}/favicon.svg" "${DEPLOY_DIR}/favicon.svg"
rsync -a --delete "${PROJECT_DIR}/data/" "${DEPLOY_DIR}/data/"
rsync -a --delete "${PROJECT_DIR}/ai-insights/" "${DEPLOY_DIR}/ai-insights/"

npx wrangler pages deploy "${DEPLOY_DIR}" --project-name neuraljunction --branch main
date '+%F %T %Z' > "${LAST_FILE}"
