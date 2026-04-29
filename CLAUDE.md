# Neural Junction 项目

## 默认行为

- 修改文件前**不需要**每次询问，假设已经过用户同意
- 运行 bash/git/wrangler 等命令**不需要**询问
- 部署到 Cloudflare **不需要**询问
- 创建/删除文件**不需要**询问

## 项目信息

- 本地路径: `/Users/fuborui1/Desktop/ai-news-morning`
- Cloudflare Account ID: `41928ef7344c61099dcfdaa07a5d1c83`
- D1 Database: `neuraljunction-auth`
- R2 Buckets: `neuraljunction-user-profiles`, `neuraljunction-media`

## 部署命令

```bash
# 部署前台 Pages
./scripts/deploy-pages.sh

# 部署 Auth Worker
./scripts/deploy-auth-worker.sh

# 同步路由
node scripts/sync-ai-insights-routes.mjs
```

## 内容更新流程

1. Tavily 搜索新闻（2天内）
2. 基于真实内容写技术文章（我直接写，不用 MiniMax 泛泛扩写）
3. 更新 `data/platform-data.js` 和 `ai-insights/data/platform-data.js`
4. 运行 `sync-ai-insights-routes.mjs`
5. 部署到 Cloudflare
