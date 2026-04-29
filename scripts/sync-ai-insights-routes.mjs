import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import vm from "node:vm";

const rootDir = process.cwd();
const appDir = path.join(rootDir, "ai-insights");
const platformDataFile = path.join(rootDir, "data", "platform-data.js");
const legacyDataFile = path.join(rootDir, "data", "news-data.js");

async function main() {
  const payload = await loadPayload();
  const items = flattenItems(payload);
  const activeIds = new Set(items.map((item) => String(item.id)));

  await removeStaleRoutes(activeIds);
  await Promise.all(items.map((item) => writeRoute(item.id)));
  console.log(`Synced ${items.length} ai-insights routes`);
}

async function loadPayload() {
  const [platformPayload, legacyPayload] = await Promise.all([
    loadPayloadFile(platformDataFile),
    loadPayloadFile(legacyDataFile),
  ]);

  const items = [
    ...flattenItems(platformPayload || { feeds: [], items: [] }),
    ...flattenItems(legacyPayload || { feeds: [], items: [] }),
  ];

  return { items };
}

async function loadPayloadFile(filePath) {
  try {
    const source = await fs.readFile(filePath, "utf8");
    const sandbox = { window: {} };
    vm.runInNewContext(source, sandbox);
    return sandbox.window.INFO_PLATFORM_DATA || sandbox.window.AI_NEWS_DATA || null;
  } catch {
    return null;
  }
}

function flattenItems(payload) {
  if (Array.isArray(payload.items)) {
    return dedupeItems(payload.items);
  }

  // Handle both array and object formats for feeds
  const feeds = payload.feeds || {};
  const feedsArray = Array.isArray(feeds) ? feeds : Object.values(feeds);
  return dedupeItems(feedsArray.flatMap((feed) => feed.items || []));
}

function dedupeItems(items) {
  const seen = new Set();
  const deduped = [];

  for (const item of items) {
    const signature = `${item.publishedAt || ""}|${item.title || ""}|${item.sourceUrl || ""}`;
    if (seen.has(signature)) continue;
    seen.add(signature);
    deduped.push(item);
  }

  return deduped;
}

async function removeStaleRoutes(activeIds) {
  const entries = await fs.readdir(appDir, { withFileTypes: true });
  const routeDirs = entries.filter((entry) => entry.isDirectory() && entry.name !== "data");

  await Promise.all(
    routeDirs.map(async (entry) => {
      if (activeIds.has(entry.name)) {
        return;
      }
      await fs.rm(path.join(appDir, entry.name), { recursive: true, force: true });
    }),
  );
}

async function writeRoute(id) {
  const routeDir = path.join(appDir, String(id));
  await fs.mkdir(routeDir, { recursive: true });
  const html = `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Neural Junction - Article</title>
    <meta name="description" content="个人知识库文章详情页，支持收藏、稍后读、笔记和划词 AI。" />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+SC:wght@400;500;600;700&family=Space+Grotesk:wght@500;700&display=swap" rel="stylesheet" />
    <link rel="stylesheet" href="../../styles.css" />
  </head>
  <body class="article-page">
    <div id="portal-cursor" class="portal-cursor" aria-hidden="true"></div>
    <main class="article-shell" id="article-shell"></main>
    <div id="toast-root" class="toast-root" aria-live="polite"></div>
    <script src="../../runtime-config.js"></script>
    <script src="../../data/platform-data.js"></script>
    <script src="../../data/news-data.js"></script>
    <script src="../../portal-core.js"></script>
    <script src="../../article.js"></script>
  </body>
</html>
`;
  await fs.writeFile(path.join(routeDir, "index.html"), html, "utf8");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
