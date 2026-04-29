#!/bin/zsh
# 定时触发提醒脚本
# 执行后等待用户回复"继续"

LOG="/Users/fuborui1/Library/Logs/ai-news-trigger.log"
TRIGGER_FILE="/tmp/ai-news-trigger-$(date +%H%M%S).lock"

echo "$(date '+%Y-%m-%d %H:%M:%S') - 定时触发已激活，等待用户确认" >> "$LOG"
echo "请在Claude Code中回复'继续'执行新闻更新" >> "$LOG"
echo "TRIGGER:$(date +%s)" > "$TRIGGER_FILE"

# 显示提醒
osascript -e 'display notification "05:30 AI新闻更新时间到！" with title "njai.tech 新闻更新"' 2>/dev/null || true
