# Neural Junction Auth API

这个 Worker 负责：

- `https://api.njai.tech` 的鉴权与同步 API
- `https://api.njai.tech/doc` 的对外 API 文档页
- `https://admin.njai.tech` 的管理页代理
- `https://njai.tech` / `https://www.njai.tech` 的站点入口收口
- 正文提取与媒体转写能力编排

当前约定：

- 所有对外 API 统一走 `https://api.njai.tech`
- `njai.tech` / `admin.njai.tech` 上误打到 `/api/*` 或 `/doc` 的请求会自动重定向到 `api.njai.tech`

当前媒体编排策略：

- 公众号 / 通用网页：优先 Worker 内云端提取
- B 站：优先 Worker 内云端提取
- 抖音：优先 Worker 内直接解析分享页 JSON、拉取视频直链并调用云端转写
