#!/bin/zsh

set -euo pipefail

WORKER_DIR="/Users/fuborui1/Desktop/ai-news-morning/cloudflare/auth-api"
WRANGLER_CONFIG="${WORKER_DIR}/wrangler.jsonc"
BUCKET_NAME="${1:-neuraljunction-user-profiles}"
BINDING_NAME="PROFILES_BUCKET"

cd "${WORKER_DIR}"

echo "Creating or confirming R2 bucket: ${BUCKET_NAME}"
if ! npx wrangler r2 bucket create "${BUCKET_NAME}"; then
  echo
  echo "R2 bucket creation failed."
  echo "If you see code 10042, enable R2 first in the Cloudflare Dashboard, then rerun:"
  echo "  ${0} ${BUCKET_NAME}"
  exit 1
fi

echo "Ensuring ${BINDING_NAME} binding exists in ${WRANGLER_CONFIG}"
node - "${WRANGLER_CONFIG}" "${BUCKET_NAME}" "${BINDING_NAME}" <<'NODE'
const fs = require("fs");

const [, , configPath, bucketName, bindingName] = process.argv;
const raw = fs.readFileSync(configPath, "utf8");
const data = JSON.parse(raw);
const buckets = Array.isArray(data.r2_buckets) ? data.r2_buckets : [];
const existing = buckets.find((entry) => entry && entry.binding === bindingName);

if (existing) {
  existing.bucket_name = bucketName;
} else {
  buckets.push({
    binding: bindingName,
    bucket_name: bucketName,
  });
}

data.r2_buckets = buckets;
fs.writeFileSync(configPath, `${JSON.stringify(data, null, 2)}\n`);
NODE

echo "Deploying worker with R2 binding"
npx wrangler deploy

echo
echo "R2 profile storage enabled."
echo "Bucket: ${BUCKET_NAME}"
echo "Health check:"
echo "  curl https://api.njai.tech/api/health"
