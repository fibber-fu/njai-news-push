#!/bin/zsh
set -euo pipefail

ROOT_DIR="/Users/fuborui1/Desktop/ai-news-morning"
ENV_FILE="/Users/fuborui1/Library/Application Support/ai-insights/update-news.env"
NODE_BIN="/Users/fuborui1/.nvm/versions/node/v24.13.0/bin/node"
SCHEDULE_WINDOWS="05:30,11:30,17:30,23:30"
REFRESH_MODE="${INFO_PLATFORM_REFRESH_MODE:-full-morning}"

if [[ -f "$ENV_FILE" ]]; then
  source "$ENV_FILE"
fi

cd "$ROOT_DIR"
printf '[%s] platform sync start\n' "$(date '+%Y-%m-%d %H:%M:%S %z')"
printf '[%s] env OPENAI=%s TAVILY=%s SLOT=%s WINDOWS=%s MODE=%s\n' "$(date '+%Y-%m-%d %H:%M:%S %z')" "${OPENAI_API_KEY:+yes}" "${TAVILY_API_KEY:+yes}" "${INFO_PLATFORM_UPDATE_SLOT:-auto}" "$SCHEDULE_WINDOWS" "$REFRESH_MODE"
export INFO_PLATFORM_SCHEDULE_WINDOWS="$SCHEDULE_WINDOWS"
export INFO_PLATFORM_REFRESH_MODE="$REFRESH_MODE"
exec "$NODE_BIN" --use-env-proxy "$ROOT_DIR/scripts/update-news.mjs" "--mode=${REFRESH_MODE}"
