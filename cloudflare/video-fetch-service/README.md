# Neural Junction Video Fetch Service

这个目录是给 `auth-api` 配套的抖音云端抓取服务。

目的：

- 把“抖音分享文案 -> 下载视频 -> 硅基流动转写 -> 返回可入库正文”从本机 relay 中拆出来
- 让 `https://api.njai.tech/api/extract-article` 可以优先走云端，不再强依赖桌面端开机

当前能力：

- `POST /api/extract/douyin`
- `GET /health`

请求体：

```json
{
  "input": "2.89 复制打开抖音，看看【...】https://v.douyin.com/xxxx/ ..."
}
```

返回字段与站内现有提取接口对齐：

- `title`
- `content`
- `sourceName`
- `sourceUrl`
- `publishedAt`
- `tool`
- `mediaType`

## 部署前提

需要在这个目录下配置：

- `SILICONFLOW_API_KEY`
- `VIDEO_FETCH_SHARED_SECRET`

本地部署命令：

```bash
cd /Users/fuborui1/Desktop/ai-news-morning/cloudflare/video-fetch-service
npm install
npx wrangler secret put SILICONFLOW_API_KEY
npx wrangler secret put VIDEO_FETCH_SHARED_SECRET
npx wrangler deploy
```

部署成功后，把生成的 Worker 地址写回鉴权 Worker：

- `VIDEO_FETCH_SERVICE_URL`
- `VIDEO_FETCH_SERVICE_SECRET`

然后重新部署 [`../auth-api`](./../auth-api/)。
