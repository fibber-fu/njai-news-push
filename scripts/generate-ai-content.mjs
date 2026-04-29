/**
 * AI 内容生成脚本
 * 每天 4 点运行，生成 5 篇 AI 新闻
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

// AI 新闻搜索关键词
const AI_SEARCH_QUERIES = [
  { query: "OpenAI GPT model release announcement 2026", domains: ["openai.com", "techcrunch.com", "venturebeat.com"] },
  { query: "Anthropic Claude new features 2026", domains: ["anthropic.com", "techcrunch.com"] },
  { query: "Google Gemini AI update 2026", domains: ["blog.google", "deepmind.google"] },
  { query: "AI coding agent Cursor Copilot Devin 2026", domains: ["cursor.com", "github.blog", "techcrunch.com"] },
  { query: "Mistral Cohere Meta AI model 2026", domains: ["mistral.ai", "cohere.ai", "ai.meta.com"] },
];

// 下一篇文章 ID（避免与现有 ID 冲突）
let NEXT_ID = 112000;

async function main() {
  console.log("🤖 开始生成 AI 内容...");

  try {
    // 1. 搜索 AI 新闻
    console.log("📡 搜索 AI 新闻...");
    const searchResults = await searchAINews();
    console.log(`   找到 ${searchResults.length} 条候选新闻`);

    // 2. 读取现有数据，获取最大 ID
    NEXT_ID = await getNextId();

    // 3. 生成文章
    console.log("✍️  生成文章内容...");
    const articles = [];
    for (let i = 0; i < Math.min(5, searchResults.length); i++) {
      const result = searchResults[i];
      const article = await generateArticle(result, i);
      if (article) {
        articles.push(article);
        console.log(`   ✅ 文章 ${i + 1}: ${article.title.substring(0, 40)}...`);
      }
    }

    if (articles.length === 0) {
      console.log("⚠️ 没有生成任何文章");
      return;
    }

    // 4. 更新数据文件
    await updateDataFiles(articles);

    console.log(`\n✅ AI 内容生成完成！生成了 ${articles.length} 篇文章`);
  } catch (error) {
    console.error("❌ 生成失败:", error);
    process.exitCode = 1;
  }
}

async function searchAINews() {
  const results = [];

  for (const searchConfig of AI_SEARCH_QUERIES) {
    try {
      const result = await tavilySearch(searchConfig.query, searchConfig.domains);
      if (result) {
        results.push(result);
      }
    } catch (e) {
      console.log(`   搜索失败: ${searchConfig.query}`);
    }
    // 避免请求过快
    await sleep(500);
  }

  return results;
}

function tavilySearch(query, domains) {
  return new Promise((resolve, reject) => {
    const postData = JSON.stringify({
      api_key: TAVILY_API_KEY,
      query,
      search_depth: "advanced",
      max_results: 3,
      include_answer: false,
      include_raw_content: false,
      domains,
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

async function generateArticle(searchResult, index) {
  const { title, url, content, source } = searchResult;

  // 使用 MiniMax 生成文章
  const prompt = `你是一个专业的中文科技新闻编辑。请根据以下信息，撰写一篇深度分析文章。

原始标题: ${title}
来源: ${source}
链接: ${url}
摘要: ${content}

要求:
1. 标题 (title): 15-30字，有洞察力，吸引人
2. 概括 (summary): 80-150字，包含核心事件和关键洞察
3. 正文 (article): 1500-2500字，分4-5段，要有深度分析和独特视角
4. 要点 (takeaways): 3条，每条20-40字

文章应该:
- 使用简体中文
- 有独到的分析和见解，不是简单翻译或摘要
- 包含行业背景和影响分析
- 适合有一定科技素养的读者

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

    const article = {
      id: NEXT_ID + index,
      feedKey: "ai",
      tag: getTagForSource(source),
      title: parsed.title || title,
      summary: parsed.summary || content.substring(0, 200),
      article: parsed.article || content,
      takeaways: parsed.takeaways || [],
      sourceName: source || new URL(url).hostname,
      sourceUrl: url,
      publishedAt: new Date().toISOString().split("T")[0],
      heatReason: "AI 领域重要更新",
      readingTime: `${Math.ceil((parsed.article || content).length / 400)} 分钟`,
      contentType: "news",
      status: index === 0 ? "live" : "archived",
      display: {
        cardTitle: parsed.title ? parsed.title.substring(0, 20) + "…" : title.substring(0, 20) + "…",
        homeLeadSummary: (parsed.summary || content).substring(0, 100) + "…",
        homeCompactSummary: (parsed.takeaways?.[0] || "AI 重要更新").substring(0, 25) + "…",
        listSummary: (parsed.summary || content).substring(0, 120) + "…",
      },
    };

    return article;
  } catch (e) {
    console.log(`   生成失败，使用原始内容: ${e.message}`);
    // 返回简化版
    return {
      id: NEXT_ID + index,
      feedKey: "ai",
      tag: getTagForSource(source),
      title,
      summary: content.substring(0, 200),
      article: content,
      takeaways: ["AI 领域重要更新"],
      sourceName: source || "Unknown",
      sourceUrl: url,
      publishedAt: new Date().toISOString().split("T")[0],
      heatReason: "AI 领域重要更新",
      readingTime: "5 分钟",
      contentType: "news",
      status: index === 0 ? "live" : "archived",
      display: {
        cardTitle: title.substring(0, 20) + "…",
        homeLeadSummary: content.substring(0, 100) + "…",
        homeCompactSummary: "AI 重要更新",
        listSummary: content.substring(0, 120) + "…",
      },
    };
  }
}

function getTagForSource(source) {
  if (!source) return "AI 动态";
  const sourceLower = source.toLowerCase();
  if (sourceLower.includes("openai")) return "模型发布";
  if (sourceLower.includes("anthropic")) return "模型发布";
  if (sourceLower.includes("google")) return "模型发布";
  if (sourceLower.includes("cursor")) return "编程工具";
  if (sourceLower.includes("github")) return "开发者工具";
  if (sourceLower.includes("mistral") || sourceLower.includes("cohere")) return "模型发布";
  if (sourceLower.includes("meta")) return "模型发布";
  return "AI 动态";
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
            // 可能是 thinking 或 text 类型
            const textContent = json.content.find((c) => c.type === "text");
            if (textContent) {
              resolve(textContent.text);
            } else {
              // 如果只有 thinking，尝试提取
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
  // 更新 platform-data.js
  await updatePlatformData(articles);

  // 更新 news-data.js
  await updateNewsData(articles);

  console.log("📁 数据文件已更新");
}

async function updatePlatformData(newArticles) {
  const content = await fs.readFile(PLATFORM_DATA_FILE, "utf8");
  const data = await loadDataFile(PLATFORM_DATA_FILE);

  if (!data) {
    console.log("⚠️ 无法读取 platform-data.js");
    return;
  }

  // 更新时间
  data.updatedAt = new Date().toISOString();
  data.latestBatchDate = new Date().toISOString().split("T")[0];

  // 确保 feeds.ai 存在
  if (!data.feeds?.ai) {
    data.feeds.ai = {
      key: "ai",
      label: "AI",
      description: "官方模型、代理、编程工具和基础设施更新",
      itemCount: 5,
      articleRange: { min: 1300, max: 3300 },
      items: [],
    };
  }

  // 添加新文章（放在最前面）
  const existingIds = new Set((data.feeds.ai.items || []).map((i) => i.id));
  const newItems = newArticles.filter((a) => !existingIds.has(a.id));
  data.feeds.ai.items = [...newItems, ...(data.feeds.ai.items || [])].slice(0, 20);

  // 更新 items 数组
  if (!data.items) data.items = [];
  const existingItemIds = new Set(data.items.map((i) => i.id));
  const newTopItems = newArticles.filter((a) => !existingItemIds.has(a.id));
  data.items = [...newTopItems, ...data.items].slice(0, 30);

  // 写回文件
  const newContent = `window.INFO_PLATFORM_DATA = ${JSON.stringify(data, null, 2)};`;
  await fs.writeFile(PLATFORM_DATA_FILE, newContent, "utf8");
  // 同时更新 ai-insights 目录（前端读取这个目录的数据）
  await fs.writeFile(path.join(AI_INSIGHTS_DATA_DIR, "platform-data.js"), newContent, "utf8");
}

async function updateNewsData(newArticles) {
  const content = await fs.readFile(NEWS_DATA_FILE, "utf8");
  const data = await loadDataFile(NEWS_DATA_FILE);

  if (!data) {
    console.log("⚠️ 无法读取 news-data.js");
    return;
  }

  // 更新时间
  data.updatedAt = new Date().toISOString();
  data.latestBatchDate = new Date().toISOString().split("T")[0];

  // 添加新文章
  if (!data.items) data.items = [];
  const existingIds = new Set(data.items.map((i) => i.id));
  const newItems = newArticles.filter((a) => !existingIds.has(a.id));
  data.items = [...newItems, ...data.items].slice(0, 30);

  // 写回文件
  const newContent = `window.AI_NEWS_DATA = ${JSON.stringify(data, null, 2)};`;
  await fs.writeFile(NEWS_DATA_FILE, newContent, "utf8");
  // 同时更新 ai-insights 目录
  await fs.writeFile(path.join(AI_INSIGHTS_DATA_DIR, "news-data.js"), newContent, "utf8");
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

main();
