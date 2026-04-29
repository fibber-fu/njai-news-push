# Neural Junction

这是一个纯静态、可直接部署的“个人信息获取 + 知识库平台”。

当前不再只做 AI 晨报，而是把内容拆成多个 feed：

- `AI`
- `综合新闻`
- `世界 / 中国`
- `热搜 / 流行`
- `商业科技`
- `创作者情报`
- `知识库`

站点仍然可以直接打开 [`index.html`](./index.html) 预览，也可以继续部署到 Pages。

## 邮箱登录与云同步

不登录也能直接用，所有数据默认保存在浏览器本地。

如果你想让阅读记录、收藏、稍后读、笔记和高亮摘录在多设备间同步，可以继续用本地服务开发，也可以直接走公网鉴权与同步：

```bash
cd /Users/fuborui1/Desktop/ai-news-morning
npm install
npm run server
```

本地开发默认服务地址是：

- `http://127.0.0.1:8787`

当前公网站点和鉴权 API 分别是：

- `https://njai.tech`
- `https://api.njai.tech`

对外 API 文档固定放在：

- `https://api.njai.tech/doc`

邮箱登录支持注册 + 密码登录，注册时仍然必须走邮箱验证码验证。原因很简单：

1. 避免邮箱写错后把云端数据绑定到错误地址。
2. 防止别人伪造你的邮箱直接读取或覆盖同步数据。
3. 验证码确认邮箱归属，密码用于后续稳定登录和多设备同步。

SMTP 配置默认从这个文件读取：

- `/Users/fuborui1/Library/Application Support/ai-insights/auth-sync.env`

当前实现已经支持用 163 SMTP 发验证码邮件，公网版本通过独立邮件中转服务发送，不会把 SMTP 凭证暴露到前端或 Pages。

### R2 用户内容存储

当前云端登录和 profile 同步已经可用，默认真源在 Cloudflare D1。

Worker 代码也已经支持把每个用户的内容对象写进 R2，路径结构会是：

- `users/<safe-name-email>/profile.json`
- `users/<safe-name-email>/favorites.json`
- `users/<safe-name-email>/later.json`
- `users/<safe-name-email>/read.json`
- `users/<safe-name-email>/notes.json`
- `users/<safe-name-email>/highlights.json`
- `users/<safe-name-email>/threads.json`
- `users/<safe-name-email>/clip-draft.json`

如果你的 Cloudflare 账号还没开通 R2，`wrangler r2 bucket list` 会返回 `code: 10042`。开通后，直接运行：

```bash
/Users/fuborui1/Desktop/ai-news-morning/scripts/enable-r2-profile-storage.sh
```

默认 bucket 名称是 `neuraljunction-user-profiles`。脚本会自动：

1. 创建 bucket
2. 把 `PROFILES_BUCKET` 绑定写进 Worker 配置
3. 重新部署 Worker

完成后检查：

```bash
curl https://api.njai.tech/api/health
```

返回里 `usingR2: true` 就说明用户内容对象已经切到 R2。

## 视频鉴藏云化

当前媒体提取分成三层：

- 上传音频 / 视频：直接由 `api.njai.tech` 调硅基流动转写
- B 站分享链接：直接由 `api.njai.tech` 在 Worker 内抓字幕或拉音频转写
- 抖音分享链接：直接由 `api.njai.tech` 在 Worker 内用移动端分享页解析视频直链，再走云端转写

现在抖音转写主链路已经不依赖本机 relay。

## 内容刷新

推荐用 Codex 自动化按下面节奏同步：

- `05:30`：AI + 新闻 + 外网发布 + 早间汇报
- `11:30`：新闻 + 外网发布
- `17:30`：新闻 + 外网发布
- `23:30`：新闻 + 外网发布

手动刷新命令：

```bash
cd /Users/fuborui1/Desktop/ai-news-morning
node ./scripts/sync-ai-insights-routes.mjs
node ./scripts/validate-content.mjs
./scripts/deploy-pages.sh
```

依赖环境变量：

- `TAVILY_API_KEY`

## 更新逻辑

当前约定是由 Codex 自动化亲自搜索、筛选和手写内容，脚本只负责机械同步：

1. 自动化代理亲自从多个来源搜索候选材料并手写中文标题、摘要、正文和 takeaways。
2. 写入前校验标题、概括、正文、takeaways、来源信息和中文比例，避免半成品进入网页。
3. 同步根目录和 [`ai-insights`](./ai-insights) 子路径的数据文件与文章路由，再发布到 `https://njai.tech`。

数据层现在分成两套：

- 旧兼容层：[`data/news-data.js`](./data/news-data.js) 和 [`ai-insights/data/news-data.js`](./ai-insights/data/news-data.js)，继续给旧 AI 列表页和旧路由使用。
- 新平台层：[`data/platform-data.js`](./data/platform-data.js) 和 [`ai-insights/data/platform-data.js`](./ai-insights/data/platform-data.js)，前端后续可以直接消费这套多 feed 数据。
