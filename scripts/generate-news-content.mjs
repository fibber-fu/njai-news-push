/**
 * 新闻内容生成脚本
 * 每 6 小时运行，生成 5 篇新闻（1-2 来自国内热搜，其余国内外重要新闻）
 *
 * 使用 Tavily 搜索 + MiniMax 撰写
 */

import fs from "node:fs/promises";
import path from "node:path";
import vm from "node:vm";
import https from "node:https";

const ROOT_DIR = "/Users/fuborui1/Desktop/ai-news-morning";
const PLATFORM_DATA_FILE = path.join(ROOT_DIR, "data", "platform-data.js");
const NEWS_DATA_FILE = path.join(ROOT_DIR, "data", "news-data.js");
const AI_INSIGHTS_DATA_DIR = path.join(ROOT_DIR, "ai-insights", "data");

// API Keys
const TAVILY_API_KEY = process.env.TAVILY_API_KEY || "";
const MINIMAX_API_KEY = process.env.MINIMAX_API_KEY || "";
const MINIMAX_BASE_URL = "https://api.minimaxi.com/anthropic/v1";

// 国内热搜搜索
const HOT_SEARCH_QUERIES = [
  { query: "微博热搜 知乎热搜 今日头条 2026", region: "cn" },
  { query: "抖音热搜 百度热搜 快手热搜", region: "cn" },
];

// 国际新闻搜索
const WORLD_NEWS_QUERIES = [
  { query: "breaking news world affairs 2026", region: "world" },
  { query: "科技行业重要新闻 2026", region: "tech" },
  { query: "国际政治经济重大事件 2026", region: "world" },
  { query: "business technology innovation 2026", region: "biz" },
  { query: "人工智能科技重要进展 2026", region: "tech" },
];

let NEXT_ID = 112000;

async function main() {
  console.log("📰 开始生成新闻内容...");

  try {
    // 1. 搜索国内热搜（1-2篇）
    console.log("🔥 搜索国内热搜...");
    const hotSearch = await searchHotNews();
    console.log(`   找到 ${hotSearch.length} 条国内热搜`);

    // 2. 搜索国际新闻（3-4篇）
    console.log("🌍 搜索国际新闻...");
    const worldNews = await searchWorldNews();
    console.log(`   找到 ${worldNews.length} 条国际新闻`);

    // 合并结果（国内 1-2 + 国际 3-4 = 5篇）
    const hotCount = Math.min(2, Math.max(1, hotSearch.length));
    const selectedHot = hotSearch.slice(0, hotCount);
    const selectedWorld = worldNews.slice(0, 5 - hotCount);
    const searchResults = [...selectedHot, ...selectedWorld];

    console.log(`   选取 ${selectedHot.length} 篇国内 + ${selectedWorld.length} 篇国际`);

    // 3. 获取下一个 ID
    NEXT_ID = await getNextId();

    // 4. 生成文章
    console.log("✍️ 生成文章内容...");
    const articles = [];
    for (let i = 0; i < Math.min(5, searchResults.length); i++) {
      const result = searchResults[i];
      const article = await generateArticle(result, i, i < hotCount ? "国内" : "国际");
      if (article) {
        articles.push(article);
        console.log(`   ✅ 文章 ${i + 1}: ${article.title.substring(0, 40)}...`);
      }
    }

    if (articles.length === 0) {
      console.log("⚠️ 没有生成任何文章");
      return;
    }

    // 5. 更新数据文件
    await updateDataFiles(articles);

    console.log(`\n✅ 新闻生成完成！生成了 ${articles.length} 篇新闻`);
  } catch (error) {
    console.error("❌ 生成失败:", error);
    process.exitCode = 1;
  }
}

async function searchHotNews() {
  const results = [];

  for (const config of HOT_SEARCH_QUERIES) {
    try {
      const result = await tavilySearch(config.query);
      if (result) {
        results.push({ ...result, region: "cn" });
      }
    } catch (e) {
      console.log(`   搜索失败: ${config.query}`);
    }
    await sleep(500);
  }

  return results;
}

async function searchWorldNews() {
  const results = [];

  for (const config of WORLD_NEWS_QUERIES) {
    try {
      const result = await tavilySearch(config.query);
      if (result) {
        results.push({ ...result, region: config.region });
      }
    } catch (e) {
      console.log(`   搜索失败: ${config.query}`);
    }
    await sleep(500);
  }

  return results;
}

function tavilySearch(query) {
  return new Promise((resolve, reject) => {
    const postData = JSON.stringify({
      api_key: TAVILY_API_KEY,
      query,
      search_depth: "basic",
      max_results: 3,
      include_answer: false,
      include_raw_content: false,
    });

    const url = new URL("https://api.tavily.com/search");
    const options = {
      hostname: url.hostname,
      path: url.pathname,
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Content-Length": Buffer.byteLength(postData),
      },
    };

    const req = https.request(options, (res) => {
      let data = "";
      res.on("data", (chunk) => (data += chunk));
      res.on("end", () => {
        try {
          const json = JSON.parse(data);
          if (json.results && json.results.length > 0) {
            const top = json.results[0];
            resolve({
              title: top.title,
              url: top.url,
              content: top.content,
              source: top.source,
            });
          } else {
            resolve(null);
          }
        } catch (e) {
          resolve(null);
        }
      });
    });

    req.on("error", reject);
    req.write(postData);
    req.end();
  });
}

async function generateArticle(searchResult, index, region) {
  const { title, url, content, source } = searchResult;

  const prompt = `你是一个专业的中文新闻编辑。请根据以下信息，撰写一篇深度新闻分析文章。

原始标题: ${title}
来源: ${source}
链接: ${url}
摘要: ${content}
区域: ${region}

要求:
1. 标题 (title): 15-30字，有新闻价值，吸引人
2. 概括 (summary): 80-150字，包含核心事件和关键信息
3. 正文 (article): 1000-2000字，分4-5段，要有背景交代和影响分析
4. 要点 (takeaways): 3条，每条20-40字

文章应该:
- 使用简体中文
- 有深度分析，不是简单复述
- 交代新闻背景和可能的影响
- 客观中立但有洞察

请以 JSON 格式返回:
{
  "title": "标题",
  "summary": "概括",
  "article": "正文",
  "takeaways": ["要点1", "要点2", "要点3"]
}`;

  try {
    const response = await minimaxChat(prompt);
    // 提取 markdown 中的 JSON
    const jsonMatch = response.match(/```json\s*([\s\S]*?)\s*```/) || response.match(/```\s*([\s\S]*?)\s*```/);
    const jsonStr = jsonMatch ? jsonMatch[1] : response;
    const parsed = JSON.parse(jsonStr);

    return {
      id: NEXT_ID + index,
      feedKey: "news",
      tag: getTagForContent(source, region),
      title: parsed.title || title,
      summary: parsed.summary || content.substring(0, 200),
      article: parsed.article || content,
      takeaways: parsed.takeaways || [],
      sourceName: source || new URL(url).hostname,
      sourceUrl: url,
      publishedAt: new Date().toISOString().split("T")[0],
      heatReason: region === "cn" ? "国内热搜话题" : "国际重要新闻",
      readingTime: `${Math.ceil((parsed.article || content).length / 400)} 分钟`,
      contentType: "news",
      status: index === 0 ? "live" : "archived",
      display: {
        cardTitle: (parsed.title || title).substring(0, 20) + "…",
        homeLeadSummary: (parsed.summary || content).substring(0, 100) + "…",
        homeCompactSummary: (parsed.takeaways?.[0] || "新闻更新").substring(0, 25) + "…",
        listSummary: (parsed.summary || content).substring(0, 120) + "…",
      },
    };
  } catch (e) {
    console.log(`   生成失败，使用原始内容: ${e.message}`);
    return {
      id: NEXT_ID + index,
      feedKey: "news",
      tag: getTagForContent(source, region),
      title,
      summary: content.substring(0, 200),
      article: content,
      takeaways: ["新闻更新"],
      sourceName: source || "Unknown",
      sourceUrl: url,
      publishedAt: new Date().toISOString().split("T")[0],
      heatReason: region === "cn" ? "国内热搜话题" : "国际重要新闻",
      readingTime: "5 分钟",
      contentType: "news",
      status: index === 0 ? "live" : "archived",
      display: {
        cardTitle: title.substring(0, 20) + "…",
        homeLeadSummary: content.substring(0, 100) + "…",
        homeCompactSummary: "新闻更新",
        listSummary: content.substring(0, 120) + "…",
      },
    };
  }
}

function getTagForContent(source, region) {
  if (!source) return region === "cn" ? "国内" : "综合";
  const sourceLower = source.toLowerCase();
  if (region === "cn") {
    if (sourceLower.includes("微博") || sourceLower.includes("weibo")) return "热搜";
    if (sourceLower.includes("抖音") || sourceLower.includes("tiktok")) return "热搜";
    if (sourceLower.includes("知乎")) return "热搜";
    if (sourceLower.includes("头条") || sourceLower.includes("toutiao")) return "热搜";
    return "国内";
  }
  if (sourceLower.includes("reuters") || sourceLower.includes("路透")) return "国际";
  if (sourceLower.includes("bbc") || sourceLower.includes("cnn")) return "国际";
  if (sourceLower.includes("techcrunch") || sourceLower.includes("verge")) return "科技";
  return "综合";
}

async function minimaxChat(prompt) {
  return new Promise((resolve, reject) => {
    const postData = JSON.stringify({
      model: "MiniMax-M2.7",
      max_tokens: 4000,
      messages: [{ role: "user", content: prompt }],
    });

    const options = {
      hostname: "api.minimaxi.com",
      path: "/anthropic/v1/messages",
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": MINIMAX_API_KEY,
        "anthropic-version": "2023-06-01",
        "Content-Length": Buffer.byteLength(postData),
      },
    };

    const req = https.request(options, (res) => {
      let data = "";
      res.on("data", (chunk) => (data += chunk));
      res.on("end", () => {
        try {
          const json = JSON.parse(data);
          if (json.content && json.content[0]) {
            const textContent = json.content.find((c) => c.type === "text");
            if (textContent) {
              resolve(textContent.text);
            } else {
              reject(new Error("Only thinking content received"));
            }
          } else if (json.error) {
            reject(new Error(json.error.message || "API Error"));
          } else {
            reject(new Error("Invalid response: " + data.substring(0, 100)));
          }
        } catch (e) {
          reject(e);
        }
      });
    });

    req.on("error", reject);
    req.write(postData);
    req.end();
  });
}

async function getNextId() {
  try {
    const platformData = await loadDataFile(PLATFORM_DATA_FILE);
    const newsData = await loadDataFile(NEWS_DATA_FILE);

    let maxId = 111000;
    const updateMax = (data) => {
      if (data?.items) {
        for (const item of data.items) {
          if (item.id && item.id > maxId) maxId = item.id;
        }
      }
      if (data?.feeds) {
        for (const feed of Object.values(data.feeds)) {
          if (feed.items) {
            for (const item of feed.items) {
              if (item.id && item.id > maxId) maxId = item.id;
            }
          }
        }
      }
    };

    updateMax(platformData);
    updateMax(newsData);
    return maxId + 1;
  } catch {
    return 112000;
  }
}

async function loadDataFile(filePath) {
  try {
    const source = await fs.readFile(filePath, "utf8");
    const sandbox = { window: {} };
    vm.runInNewContext(source, sandbox);
    return sandbox.window.INFO_PLATFORM_DATA || sandbox.window.AI_NEWS_DATA || null;
  } catch {
    return null;
  }
}

async function updateDataFiles(articles) {
  await updatePlatformData(articles);
  await updateNewsData(articles);
  console.log("📁 数据文件已更新");
}

async function updatePlatformData(newArticles) {
  const data = await loadDataFile(PLATFORM_DATA_FILE);
  if (!data) {
    console.log("⚠️ 无法读取 platform-data.js");
    return;
  }

  data.updatedAt = new Date().toISOString();
  data.latestBatchDate = new Date().toISOString().split("T")[0];

  // 确保 feeds.news 存在
  if (!data.feeds?.news) {
    data.feeds.news = {
      key: "news",
      label: "新闻",
      description: "综合新闻热点",
      itemCount: 5,
      articleRange: { min: 1000, max: 3000 },
      items: [],
    };
  }

  // 添加新文章
  const existingIds = new Set((data.feeds.news.items || []).map((i) => i.id));
  const newItems = newArticles.filter((a) => !existingIds.has(a.id));
  data.feeds.news.items = [...newItems, ...(data.feeds.news.items || [])].slice(0, 20);

  if (!data.items) data.items = [];
  const existingItemIds = new Set(data.items.map((i) => i.id));
  const newTopItems = newArticles.filter((a) => !existingItemIds.has(a.id));
  data.items = [...newTopItems, ...data.items].slice(0, 30);

  const newContent = `window.INFO_PLATFORM_DATA = ${JSON.stringify(data, null, 2)};`;
  await fs.writeFile(PLATFORM_DATA_FILE, newContent, "utf8");
  await fs.writeFile(path.join(AI_INSIGHTS_DATA_DIR, "platform-data.js"), newContent, "utf8");
}

async function updateNewsData(newArticles) {
  const data = await loadDataFile(NEWS_DATA_FILE);
  if (!data) {
    console.log("⚠️ 无法读取 news-data.js");
    return;
  }

  data.updatedAt = new Date().toISOString();
  data.latestBatchDate = new Date().toISOString().split("T")[0];

  if (!data.items) data.items = [];
  const existingIds = new Set(data.items.map((i) => i.id));
  const newItems = newArticles.filter((a) => !existingIds.has(a.id));
  data.items = [...newItems, ...data.items].slice(0, 30);

  const newContent = `window.AI_NEWS_DATA = ${JSON.stringify(data, null, 2)};`;
  await fs.writeFile(NEWS_DATA_FILE, newContent, "utf8");
  await fs.writeFile(path.join(AI_INSIGHTS_DATA_DIR, "news-data.js"), newContent, "utf8");
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

main();
