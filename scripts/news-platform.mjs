import dns from "node:dns";
import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";
import vm from "node:vm";

dns.setDefaultResultOrder("ipv4first");

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

const legacyDataFiles = [
  path.join(rootDir, "data", "news-data.js"),
  path.join(rootDir, "ai-insights", "data", "news-data.js"),
];

const platformDataFiles = [
  path.join(rootDir, "data", "platform-data.js"),
  path.join(rootDir, "ai-insights", "data", "platform-data.js"),
];

const routeSyncScript = path.join(rootDir, "scripts", "sync-ai-insights-routes.mjs");
const generatedDir = path.join(rootDir, ".generated");
const candidatesFile = path.join(generatedDir, "last-candidates.json");

const TAVILY_API_KEY = process.env.TAVILY_API_KEY;
const OPENAI_API_KEY = process.env.OPENAI_API_KEY;

const AI_ITEM_TARGET = 5;
const AI_ITEM_LENGTH = { min: 1300, max: 3300 };
const DEFAULT_ARTICLE_LENGTH = { min: 1000, max: 3000 };
const PLATFORM_ITEM_LIMITS = {
  ai: 24,
  news: 16,
  worldChina: 16,
  trending: 12,
  businessTech: 16,
  creatorIntel: 12,
  knowledge: 0,
};

const NEWS_SCHEDULE_WINDOWS = ["05:30", "11:30", "17:30", "23:30"];
const AI_SCHEDULE_WINDOWS = ["05:30"];
const REFRESH_MODES = new Set(["full-morning", "news-only"]);

const aiPrimaryDomains = [
  "openai.com",
  "anthropic.com",
  "blog.google",
  "deepmind.google",
  "developers.googleblog.com",
  "cloud.google.com",
  "news.microsoft.com",
  "blogs.microsoft.com",
  "github.blog",
  "cursor.com",
  "mistral.ai",
  "cohere.com",
  "ai.meta.com",
  "about.fb.com",
  "blogs.nvidia.com",
  "nvidia.com",
  "runwayml.com",
  "elevenlabs.io",
  "midjourney.com",
  "perplexity.ai",
  "stability.ai",
  "aws.amazon.com",
  "deepseek.com",
  "moonshot.ai",
  "x.ai",
];

const broadNewsDomains = [
  "reuters.com",
  "apnews.com",
  "bbc.com",
  "npr.org",
  "cnn.com",
  "bloomberg.com",
  "techcrunch.com",
  "venturebeat.com",
  "theverge.com",
  "axios.com",
  "barrons.com",
  "wsj.com",
];

const creatorDomains = [
  "blog.youtube",
  "about.instagram.com",
  "newsroom.tiktok.com",
  "about.fb.com",
  "patreon.com",
  "substack.com",
  "blog.adobe.com",
  "www.canva.com",
  "support.google.com",
];

const AI_FEED = {
  key: "ai",
  label: "AI",
  description: "官方模型、代理、编程工具和基础设施更新",
  itemCount: AI_ITEM_TARGET,
  minCandidates: 8,
  articleRange: AI_ITEM_LENGTH,
  searchPlans: [
    {
      query: "official AI model release announcement last 7 days",
      timeRange: "week",
      maxResults: 10,
      includeDomains: aiPrimaryDomains,
    },
    {
      query: "AI coding agent developer tools official announcement last 7 days",
      timeRange: "week",
      maxResults: 10,
      includeDomains: [...aiPrimaryDomains, "techcrunch.com", "venturebeat.com"],
    },
    {
      query: "AI infrastructure inference chips training framework official announcement last 7 days",
      timeRange: "week",
      maxResults: 10,
      includeDomains: [...aiPrimaryDomains, "techcrunch.com", "venturebeat.com", "reuters.com"],
    },
    {
      query: "multimodal AI voice video image tool launch official announcement last 7 days",
      timeRange: "week",
      maxResults: 10,
      includeDomains: [...aiPrimaryDomains, "techcrunch.com", "venturebeat.com", "theverge.com"],
    },
    {
      query: "AI product launch funding developer tools Reuters TechCrunch VentureBeat this week",
      timeRange: "week",
      maxResults: 10,
      includeDomains: ["reuters.com", "techcrunch.com", "venturebeat.com", "theverge.com", "axios.com", "businessinsider.com"],
    },
  ],
  fallbackSearchPlans: [
    {
      query: "biggest AI news this week models agents enterprise open source",
      timeRange: "week",
      maxResults: 10,
      includeDomains: [
        ...aiPrimaryDomains,
        "techcrunch.com",
        "venturebeat.com",
        "theverge.com",
        "businessinsider.com",
        "barrons.com",
        "axios.com",
        "semafor.com",
        "reuters.com",
        "arstechnica.com",
        "the-decoder.com",
      ],
    },
    {
      query: "AI company official blog announcements this week",
      timeRange: "week",
      maxResults: 10,
      includeDomains: aiPrimaryDomains,
    },
    {
      query: "AI startup launch model tool product this week",
      timeRange: "week",
      maxResults: 10,
      includeDomains: [
        ...aiPrimaryDomains,
        "techcrunch.com",
        "venturebeat.com",
        "theverge.com",
        "businessinsider.com",
        "barrons.com",
        "axios.com",
        "semafor.com",
        "reuters.com",
        "arstechnica.com",
        "the-decoder.com",
      ],
    },
  ],
};

const PLATFORM_FEEDS = [
  AI_FEED,
  {
    key: "news",
    label: "综合新闻",
    description: "跨行业的重要新闻、政策和商业信号",
    itemCount: 2,
    articleRange: { min: 1200, max: 2600 },
    searchPlans: [
      {
        query: "Reuters AP BBC top breaking news business technology last 3 days",
        timeRange: "week",
        maxResults: 8,
        includeDomains: ["reuters.com", "apnews.com", "bbc.com", "cnn.com", "npr.org", "axios.com"],
      },
      {
        query: "global business and technology news Reuters CNBC Bloomberg this week",
        timeRange: "week",
        maxResults: 8,
        includeDomains: ["reuters.com", "apnews.com", "bbc.com", "cnn.com", "npr.org", "axios.com", "bloomberg.com"],
      },
    ],
  },
  {
    key: "worldChina",
    label: "世界 / 中国",
    description: "国际局势、全球经济和中国相关动态",
    itemCount: 2,
    articleRange: { min: 1200, max: 2600 },
    searchPlans: [
      {
        query: "Reuters China world politics economy technology last 7 days",
        timeRange: "week",
        maxResults: 8,
        includeDomains: ["reuters.com", "apnews.com", "bbc.com", "chinadaily.com.cn", "xinhua.net", "globaltimes.cn"],
      },
      {
        query: "China world news policy economy Reuters AP BBC this week",
        timeRange: "week",
        maxResults: 8,
        includeDomains: ["reuters.com", "apnews.com", "bbc.com", "chinadaily.com.cn", "xinhua.net"],
      },
    ],
  },
  {
    key: "trending",
    label: "热搜 / 流行",
    description: "事实热搜、热门话题和大众讨论焦点",
    itemCount: 1,
    articleRange: { min: 1000, max: 2200 },
    searchPlans: [
      {
        query: "Google Trends daily trending searches factual news this week",
        timeRange: "week",
        maxResults: 8,
        includeDomains: ["trends.google.com", "news.google.com", "reuters.com", "apnews.com"],
      },
      {
        query: "viral trending topics factual reporting social platforms this week",
        timeRange: "week",
        maxResults: 8,
        includeDomains: ["reuters.com", "apnews.com", "bbc.com", "theverge.com", "cnn.com"],
      },
    ],
  },
  {
    key: "businessTech",
    label: "商业科技",
    description: "企业服务、芯片、云和创业公司的关键变化",
    itemCount: 2,
    articleRange: { min: 1200, max: 2600 },
    searchPlans: [
      {
        query: "TechCrunch VentureBeat startup enterprise AI news this week",
        timeRange: "week",
        maxResults: 8,
        includeDomains: ["techcrunch.com", "venturebeat.com", "axios.com", "barrons.com", "reuters.com"],
      },
      {
        query: "cloud semiconductors enterprise software market Reuters this week",
        timeRange: "week",
        maxResults: 8,
        includeDomains: ["reuters.com", "cnbc.com", "bloomberg.com", "techcrunch.com"],
      },
    ],
  },
  {
    key: "creatorIntel",
    label: "创作者情报",
    description: "内容平台、创作者工具和分发变动",
    itemCount: 1,
    articleRange: { min: 1000, max: 2200 },
    searchPlans: [
      {
        query: "creator economy platform update YouTube TikTok Instagram Patreon Substack this week",
        timeRange: "week",
        maxResults: 8,
        includeDomains: creatorDomains,
      },
      {
        query: "creator tools update newsletter podcast short video 2026",
        timeRange: "week",
        maxResults: 8,
        includeDomains: creatorDomains,
      },
    ],
  },
  {
    key: "knowledge",
    label: "知识库",
    description: "由新闻和摘录沉淀出的长期笔记",
    itemCount: 0,
    articleRange: { min: 1000, max: 2200 },
    searchPlans: [],
  },
];

export async function runContentRefresh(options = {}) {
  const mode = resolveRefreshMode(options);
  const includeAiRefresh = mode === "full-morning";
  ensureEnv(mode);
  await fs.mkdir(generatedDir, { recursive: true });

  const existingLegacy = await loadDataset(legacyDataFiles, createLegacySeed);
  const existingPlatform = await loadDataset(platformDataFiles, createPlatformSeed);

  let normalizedAiDraft = { items: [] };
  let mergedLegacy = existingLegacy;
  let mergedPlatformAi = mergeRecentFeed([], existingPlatform.feeds.ai.items, PLATFORM_ITEM_LIMITS.ai);

  if (includeAiRefresh) {
    const aiCandidates = await safeCollectCandidates(AI_FEED);
    const aiDraft = await safeGenerateAiDraft(aiCandidates);
    normalizedAiDraft = normalizeAiDraft(aiDraft);
    if (!validateAiDraft(normalizedAiDraft)) {
      normalizedAiDraft.items = [];
    }
    mergedLegacy = mergeLegacyArchive(existingLegacy, normalizedAiDraft.items);
    mergedPlatformAi = mergeRecentFeed(
      [],
      normalizedAiDraft.items.length ? normalizedAiDraft.items : existingPlatform.feeds.ai.items,
      PLATFORM_ITEM_LIMITS.ai,
    );
  }

  const broadFeedCandidates = await safeCollectBroadCandidates();
  const platformDraft = await safeGeneratePlatformDraft(broadFeedCandidates, mergedPlatformAi);
  const normalizedPlatformDraft = normalizePlatformDraft(platformDraft);
  if (!validatePlatformDraft(normalizedPlatformDraft)) {
    normalizedPlatformDraft.feeds = {};
  }

  const hasFreshContent =
    normalizedAiDraft.items.length > 0 ||
    Object.values(normalizedPlatformDraft.feeds || {}).some((items) => Array.isArray(items) && items.length > 0);

  const nextPlatform = mergePlatformSnapshot(existingPlatform, mergedPlatformAi, normalizedPlatformDraft, hasFreshContent);

  const legacyOutput = serializeLegacyArchive(mergedLegacy);
  const platformOutput = serializePlatformSnapshot(nextPlatform);

  const writeResults = await Promise.all([
    ...legacyDataFiles.map((file) => writeFileIfChanged(file, legacyOutput)),
    ...platformDataFiles.map((file) => writeFileIfChanged(file, platformOutput)),
  ]);
  const updated = writeResults.some(Boolean);

  if (!updated) {
    console.log("No new content detected. Existing datasets left unchanged.");
    return {
      updated: false,
      legacyCount: existingLegacy.items?.length || 0,
      platformCount: existingPlatform.items?.length || 0,
      mode,
    };
  }

  await import(pathToFileURL(routeSyncScript).href);

  console.log(
    `Updated legacy AI archive (${mergedLegacy.items.length} items) and platform snapshot (${nextPlatform.items.length} items).`,
  );

  return {
    updated,
    legacyCount: mergedLegacy.items.length,
    platformCount: nextPlatform.items.length,
    mode,
  };
}

function resolveRefreshMode(options = {}) {
  const requested = String(
    options.mode ||
    process.env.INFO_PLATFORM_REFRESH_MODE ||
    process.argv.find((arg) => arg.startsWith("--mode="))?.split("=")[1] ||
    "full-morning",
  ).trim();
  return REFRESH_MODES.has(requested) ? requested : "full-morning";
}

async function safeCollectBroadCandidates() {
  try {
    return await collectBroadCandidates();
  } catch (error) {
    console.warn(`Broad candidate collection skipped: ${error.message}`);
    return {};
  }
}

async function safeCollectCandidates(feed) {
  try {
    return await collectCandidates(feed);
  } catch (error) {
    console.warn(`Candidate collection skipped for ${feed.key}: ${error.message}`);
    return [];
  }
}

async function safeGenerateAiDraft(candidates) {
  try {
    return await generateAiDraft(candidates);
  } catch (error) {
    console.warn(`AI draft generation fell back to synthesis: ${error.message}`);
    try {
      return await synthesizeAiDraft(candidates);
    } catch (fallbackError) {
      console.warn(`AI synthesis fallback skipped: ${fallbackError.message}`);
      return { items: [] };
    }
  }
}

async function safeGeneratePlatformDraft(broadFeedCandidates, mergedAiItems) {
  try {
    return await generatePlatformDraft(broadFeedCandidates, mergedAiItems);
  } catch (error) {
    console.warn(`Platform draft generation fell back to synthesis: ${error.message}`);
    try {
      return await synthesizePlatformDraft(broadFeedCandidates);
    } catch (fallbackError) {
      console.warn(`Platform synthesis fallback skipped: ${fallbackError.message}`);
      return { feeds: {} };
    }
  }
}

async function collectBroadCandidates() {
  const collected = {};
  await Promise.all(
    PLATFORM_FEEDS.filter((feed) => feed.key !== "ai").map(async (feed) => {
      collected[feed.key] = await collectCandidates(feed);
    }),
  );
  return collected;
}

async function collectCandidates(feed) {
  const deduped = new Map();
  await mergeSearchPlans(deduped, feed.searchPlans);

  const minCandidates = feed.minCandidates || feed.itemCount || 0;
  if (feed.fallbackSearchPlans?.length && deduped.size < minCandidates) {
    await mergeSearchPlans(deduped, feed.fallbackSearchPlans);
  }

  return Array.from(deduped.values())
    .filter((item) => item.content || item.title)
    .filter((item) => isUsableCandidateForFeed(feed, item))
    .sort((a, b) => b.score - a.score);
}

async function mergeSearchPlans(deduped, plans) {
  const batches = await Promise.all(
    plans.map((plan) =>
      tavilySearch({
        query: plan.query,
        max_results: plan.maxResults,
        time_range: plan.timeRange,
        search_depth: "advanced",
        topic: "general",
        include_domains: plan.includeDomains,
        include_raw_content: true,
      }),
    ),
  );

  for (const batch of batches) {
    for (const result of batch.results || []) {
      const url = normalizeUrl(result.url);
      if (!url) continue;

      const content = [result.content, result.raw_content].filter(Boolean).join("\n\n").trim();
      const score = Number(result.score || 0);
      const current = deduped.get(url);

      if (!current || score > current.score) {
        deduped.set(url, {
          url,
          title: result.title || "",
          score,
          sourceName: extractSourceName(url),
          content,
        });
      }
    }
  }
}

async function generateAiDraft(candidates) {
  const selected = await enrichCandidates(candidates, 14);
  if (selected.length < AI_FEED.minCandidates) {
    throw new Error(`Not enough AI news candidates after fallback: ${selected.length}`);
  }
  await fs.writeFile(candidatesFile, JSON.stringify(selected, null, 2), "utf8");

  const sourceDigest = selected
    .map(
      (item, index) =>
        `来源 ${index + 1}\n标题: ${item.title}\n站点: ${item.sourceName}\n链接: ${item.url}\n材料:\n${item.content.slice(0, 5000)}`,
    )
    .join("\n\n");

  const prompt = [
    "你是一名中文 AI 新闻主编。请只基于我提供的材料，产出 5 条最近比较火的 AI 技术和应用日报内容。",
    "",
    "硬性要求：",
    "1. 只输出 JSON，不要输出 Markdown。",
    '2. 顶层结构必须是 {"items":[...]}。',
    "3. items 必须正好 5 条。",
    "4. 每条字段必须完整：tag,title,summary,article,takeaways,sourceName,sourceUrl,publishedAt,heatReason,readingTime,display。",
    "5. title 要适合站内列表展示，不要保留原标题里的站点后缀、栏目后缀和省略式残句。",
    "6. summary 为 80-160 个中文字符，给列表页看，不要复读标题。",
    "7. article 为 1300-3000 个中文字符，要求由浅入深，适合网页展开阅读；自然分成 6-9 段，用两个换行分隔。",
    "8. 如果材料不足以支撑一篇完整正文，就不要凑数，也不要把原文残句硬拼成正文。",
    "9. takeaways 必须是长度为 3 的字符串数组。",
    "10. display 必须包含 cardTitle, homeLeadSummary, homeCompactSummary, listSummary 四个字符串字段。",
    "11. publishedAt 尽量给出精确日期，格式 YYYY-MM-DD；如果材料里只有月份或模糊日期，也要做最保守推断。",
    "12. 优先选最近 30 天内、讨论度高、彼此不重复的主题，尽量覆盖模型发布、开发工具、企业应用、开源项目等不同方向。",
    "13. 不要编造不存在的融资、合作或数字；拿不准就写得保守。",
    "",
    "写作要求：",
    "- 中文表达克制、清晰，不要营销腔。",
    "- 第一段讲“这是什么”，第二段讲“为什么突然热”，后面再讲技术点、应用落地、行业影响与普通用户怎么看。",
    "- 文章允许做合理推断，但不要超出材料明显可支持的范围。",
    "- title 适合首页卡片展示，控制在 28 个中文字符以内。",
    "- display.cardTitle 适合短卡标题；display.homeLeadSummary 60-110 中文字；display.homeCompactSummary 18-34 中文字；display.listSummary 80-160 中文字。",
    '- readingTime 用 "X 分钟" 格式。',
    "",
    "候选材料如下：",
    sourceDigest,
  ]
    .filter(Boolean)
    .join("\n");

  const result = await callOpenAIJson(prompt);
  return JSON.parse(result);
}

function normalizeAiDraft(payload) {
  const items = Array.isArray(payload?.items) ? payload.items : [];
  const normalized = items.slice(0, AI_ITEM_TARGET).map((item) => normalizeItem(item, "ai", "OpenAI", "news"));
  return { items: normalized };
}

function validateAiDraft(payload) {
  if (!payload || !Array.isArray(payload.items)) {
    return false;
  }

  if (payload.items.length === 0) {
    return false;
  }

  if (payload.items.length !== AI_ITEM_TARGET) {
    console.warn(`AI draft item count mismatch: expected ${AI_ITEM_TARGET}, got ${payload.items.length}`);
    return false;
  }

  for (const item of payload.items) {
    if (!validateItem(item, ["tag", "title", "summary", "article", "takeaways", "sourceName", "sourceUrl", "publishedAt", "heatReason", "readingTime"])) {
      return false;
    }
  }

  return true;
}

async function generatePlatformDraft(broadFeedCandidates, mergedAiItems) {
  const feedBlocks = PLATFORM_FEEDS.filter((feed) => feed.key !== "ai")
    .map((feed) => {
      const candidates = broadFeedCandidates[feed.key] || [];
      const digest = candidates
        .slice(0, 4)
        .map(
          (item, index) =>
            `候选 ${index + 1}\n标题: ${item.title}\n站点: ${item.sourceName}\n链接: ${item.url}\n材料:\n${item.content.slice(0, 2200)}`,
        )
        .join("\n\n");

      return [
        `板块: ${feed.label}`,
        `标识: ${feed.key}`,
        `数量目标: ${feed.itemCount}`,
        `篇幅范围: ${feed.articleRange.min}-${feed.articleRange.max} 字左右`,
        `简述: ${feed.description}`,
        digest || "候选材料为空，保守返回空数组。",
      ].join("\n");
    })
    .join("\n\n---\n\n");

  const aiDigest = mergedAiItems
    .slice(0, AI_ITEM_TARGET)
    .map(
      (item, index) =>
        `AI 候选 ${index + 1}\n标题: ${item.title}\n站点: ${item.sourceName}\n链接: ${item.sourceUrl || ""}\n摘要: ${item.summary}\n`,
    )
    .join("\n");

  const prompt = [
    "你是一名中文个人信息平台的总编辑。请只基于候选材料，为多个信息板块生成当前批次内容。",
    "",
    "输出 JSON only，结构必须是：",
    '{ "feeds": { "news": { "items": [] }, "worldChina": { "items": [] }, "trending": { "items": [] }, "businessTech": { "items": [] }, "creatorIntel": { "items": [] } } }',
    "",
    "全局规则：",
    "1. 不要输出 Markdown。",
    "2. 不要编造不存在的数字、合作或融资；尽量保守。",
    "3. 每条内容都要适合直接进入网页卡片和文章页。",
    "4. 每条 item 必须包含：tag,title,summary,article,takeaways,sourceName,sourceUrl,publishedAt,heatReason,readingTime,feedKey,contentType,status,display。",
    "5. title 要适合列表展示，不要保留站点后缀、频道名和明显残缺的英文标题。",
    "6. summary 要短、准、具体，尽量 70-150 个中文字符。",
    "7. takeaways 必须是 3 条字符串数组。",
    "8. news/worldChina/businessTech 最多 2 条，其余板块 1 条即可；候选不够时返回空数组，不要拿半成品凑数。",
    "9. 所有板块的 article 都必须是 1000-3000 个中文字符，适合点开直接阅读全文。",
    "10. 如果候选材料不足以支撑长正文，就不要生成该条。",
    "11. feedKey 必须和板块标识一致，contentType 统一写 news。",
    "12. status 优先写 live；如果是明显基于候选概括的条目，可写 curated。",
    "13. display 必须包含 cardTitle, homeLeadSummary, homeCompactSummary, listSummary 四个字符串字段，用于首页和栏目页的不同长度展示。",
    "14. display.cardTitle 14-28 中文字，display.homeLeadSummary 60-110 中文字，display.homeCompactSummary 18-34 中文字，display.listSummary 80-160 中文字。",
    "",
    "AI 候选材料：",
    aiDigest,
    "",
    "其他板块候选材料：",
    feedBlocks,
  ]
    .filter(Boolean)
    .join("\n");

  const result = await callOpenAIJson(prompt);
  return JSON.parse(result);
}

function normalizePlatformDraft(payload) {
  const feeds = {};
  for (const feed of PLATFORM_FEEDS.filter((feed) => feed.key !== "ai")) {
    const items = Array.isArray(payload?.feeds?.[feed.key]?.items)
      ? payload.feeds[feed.key].items
      : [];
    feeds[feed.key] = items.map((item) => normalizeItem(item, feed.key, feed.label, "news"));
  }
  return { feeds };
}

function validatePlatformDraft(payload) {
  if (!payload || typeof payload !== "object" || !payload.feeds) {
    return false;
  }

  for (const feed of PLATFORM_FEEDS.filter((feed) => feed.key !== "ai")) {
    const items = Array.isArray(payload.feeds[feed.key]) ? payload.feeds[feed.key] : [];
    for (const item of items) {
      if (!validateItem(item, ["tag", "title", "summary", "article", "takeaways", "sourceName", "sourceUrl", "publishedAt", "heatReason", "readingTime", "feedKey", "contentType", "status"])) {
        return false;
      }
    }
  }

  return true;
}

async function synthesizeAiDraft(candidates) {
  const enriched = await enrichCandidates(candidates, 12);
  const selected = pickTopCandidates(enriched, AI_ITEM_TARGET);
  return {
    items: selected.map((candidate) => synthesizeFeedItem(AI_FEED, candidate)).filter(Boolean),
  };
}

async function synthesizePlatformDraft(broadFeedCandidates) {
  const feeds = {};
  for (const feed of PLATFORM_FEEDS.filter((entry) => entry.key !== "ai")) {
    const rawCandidates = Array.isArray(broadFeedCandidates?.[feed.key]) ? broadFeedCandidates[feed.key] : [];
    const candidates = await enrichCandidates(rawCandidates, Math.max((feed.itemCount || 1) * 3, 4));
    const selected = pickTopCandidates(candidates, feed.itemCount || 1);
    feeds[feed.key] = {
      items: selected.map((candidate) => synthesizeFeedItem(feed, candidate)).filter(Boolean),
    };
  }
  return { feeds };
}

function pickTopCandidates(candidates, limit) {
  const next = [];
  const seen = new Set();
  for (const candidate of Array.isArray(candidates) ? candidates : []) {
    const key = normalizeUrl(candidate.url) || `${candidate.title}|${candidate.sourceName}`;
    if (!key || seen.has(key)) continue;
    seen.add(key);
    next.push(candidate);
    if (next.length >= limit) break;
  }
  return next;
}

function synthesizeFeedItem(feed, candidate) {
  const title = cleanCandidateTitle(candidate.title, candidate.sourceName);
  const sourceName = candidate.sourceName || extractSourceName(candidate.url);
  const paragraphs = extractCandidateParagraphs(candidate.content);
  const facts = paragraphs.slice(0, 3).map((part) => part.slice(0, 180));
  const publishedAt = extractPublishedAt(candidate, facts) || toYmd(new Date());
  const summaryCore = facts[0] || title || "当前抓到的真实来源内容值得继续跟进。";
  const articleParagraphs = (paragraphs.length ? paragraphs : [summaryCore]).slice(0, feed.key === "ai" ? 14 : 12);
  const article = articleParagraphs.join("\n\n").trim();
  const takeaways = buildFallbackTakeaways(feed, sourceName, facts);
  const heatReason = `当前批次的真实来源更新里，这条内容适合进入 ${feed.label} 板块。`;
  if (!title || !candidate.url) return null;
  if (textLength(summaryCore) < 24) return null;
  if (textLength(article) < minimumArticleLength(feed.key)) return null;

  return {
    id: stableItemId(feed.key, candidate),
    feedKey: feed.key,
    tag: feed.label,
    title,
    summary: summaryCore.slice(0, feed.key === "ai" ? 150 : 110),
    article,
    takeaways,
    sourceName,
    sourceUrl: candidate.url || "",
    publishedAt,
    heatReason,
    readingTime: estimateReadingTime(articleParagraphs.join(" ")),
    contentType: feed.key === "knowledge" ? "note" : "news",
    status: "live",
    display: buildDisplayFields({
      title,
      summary: summaryCore,
      article,
      takeaways,
      heatReason,
    }),
  };
}

function buildFallbackTakeaways(feed, sourceName, facts) {
  return [
    `${feed.label} 板块已补进 ${sourceName} 的新内容。`,
    facts[0] || "这条内容可以作为后续跟进入口。",
    "保留原始来源链接，方便继续核对和追踪后续更新。",
  ].slice(0, 3);
}

function stableItemId(feedKey, candidate) {
  const base = {
    ai: 110000,
    news: 210000,
    worldChina: 310000,
    trending: 410000,
    businessTech: 510000,
    creatorIntel: 610000,
    knowledge: 710000,
  }[feedKey] || 910000;
  const raw = normalizeUrl(candidate?.url || "") || `${feedKey}|${candidate?.title || ""}|${candidate?.sourceName || ""}`;
  return base + stableNumberHash(raw, 89999);
}

function cleanCandidateTitle(title, sourceName) {
  return String(title || "")
    .replace(/\s+\|\s+[^|]+$/g, "")
    .replace(/\s+-\s+(Reuters|AP News|BBC|TechCrunch|VentureBeat)$/i, "")
    .replace(new RegExp(`\\s+\\|\\s+${escapeRegex(String(sourceName || ""))}$`, "i"), "")
    .trim();
}

function sanitizeCandidateText(content) {
  return String(content || "")
    .replace(/\[\.\.\.\]/g, " ")
    .replace(/Advertisement\s*[·•]?\s*Scroll to continue/gi, " ")
    .replace(/Report AdImage \d+/gi, " ")
    .replace(/Image \d+:[^.!?\n]+/gi, " ")
    .replace(/Reuters provides business, financial, national and international news[^.!?\n]*[.!?]/gi, " ")
    .replace(/Data is a real-time snapshot[^.!?\n]*[.!?]/gi, " ")
    .replace(/Our Standards:[^.!?\n]*[.!?]/gi, " ")
    .replace(/Purchase Licensing Rights[^.!?\n]*[.!?]/gi, " ")
    .replace(/Stay Informed[^.!?\n]*[.!?]/gi, " ")
    .replace(/Information you can trust[^.!?\n]*[.!?]/gi, " ")
    .replace(/Follow Us[^.!?\n]*[.!?]/gi, " ")
    .replace(/LSEG Products[^.!?\n]*[.!?]/gi, " ")
    .replace(/Workspace, opens new tab[^.!?\n]*[.!?]/gi, " ")
    .replace(/Data Catalogue, opens new tab[^.!?\n]*[.!?]/gi, " ")
    .replace(/Catch up with Startups Weekly[^.!?\n]*[.!?]/gi, " ")
    .replace(/Choose CNBC as your preferred source on Google[^.!?\n]*[.!?]/gi, " ")
    .replace(/Global Business and Financial News[^.!?\n]*[.!?]/gi, " ")
    .replace(/Data is a real-time snapshot[^.!?\n]*[.!?]/gi, " ")
    .replace(/Closing Bell: Overtime[^.!?\n]*[.!?]/gi, " ")
    .replace(/Read more CNBC tech news[^.!?\n]*[.!?]/gi, " ")
    .replace(/Watch Live[^.!?\n]*[.!?]/gi, " ")
    .replace(/Skip to main content[^.!?\n]*[.!?]/gi, " ")
    .replace(/Exclusive news, data and analytics for financial market professionals[^.!?\n]*[.!?]/gi, " ")
    .replace(/Learn more about Refinitiv[^.!?\n]*[.!?]/gi, " ")
    .replace(/View Comments[^.!?\n]*[.!?]/gi, " ")
    .replace(/Skip to content/gi, " ")
    .replace(/Sign up now/gi, " ")
    .replace(/\s+/g, " ")
    .replace(/#+\s*/g, "")
    .trim();
}

function extractCandidateParagraphs(content) {
  const rawParts = sanitizeCandidateText(content)
    .split(/(?<=[。！？.!?])\s+/)
    .map((part) => part.trim())
    .filter(Boolean)
    .filter((part) => part.length > 40)
    .filter((part) => !isBoilerplateFragment(part))
    .filter((part) => !/skip to content|sign in|subscribe|newsletter|terms of service|privacy policy/i.test(part))
    .filter((part) => !/^image \d+/i.test(part))
    .filter((part) => !/^topics\b/i.test(part))
    .filter((part) => !/^latest\b/i.test(part))
    .filter((part) => !/copyright|all rights reserved/i.test(part))
    .filter((part) => !/please enable javascript/i.test(part));

  const unique = [];
  const seen = new Set();
  for (const part of rawParts) {
    const clipped = part.slice(0, 560).trim();
    if (!clipped) continue;
    const key = clipped.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(clipped);
    if (unique.length >= 18) break;
  }
  return unique;
}

function isBoilerplateFragment(text) {
  return /information you can trust|follow us|lseg products|workspace, opens new tab|data catalogue, opens new tab|choose cnbc as your preferred source|global business and financial news|data is a real-time snapshot|closing bell: overtime|read more cnbc tech news|watch live|skip navigation|skip to main content|markets pre-markets|create free account|latest headlines|newsletters|exclusive news, data and analytics|learn more about refinitiv|all rights reserved/i.test(
    String(text || ""),
  );
}

function extractCandidateFacts(content) {
  return extractCandidateParagraphs(content)
    .slice(0, 4)
    .map((part) => part.slice(0, 180));
}

function extractPublishedAt(candidate, facts = []) {
  const inputs = [candidate?.content || "", candidate?.title || "", candidate?.url || "", ...facts];
  for (const input of inputs) {
    const iso = String(input).match(/\b(20\d{2}-\d{2}-\d{2})\b/);
    if (iso) return iso[1];
    const en = String(input).match(/\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2},\s+(20\d{2})\b/i);
    if (en) {
      const parsed = new Date(en[0]);
      if (!Number.isNaN(parsed.getTime())) return toYmd(parsed);
    }
  }
  return "";
}

function estimateReadingTime(text) {
  const length = String(text || "").replace(/\s+/g, "").length;
  return `${Math.max(3, Math.min(8, Math.round(length / 260)))} 分钟`;
}

function isUsableCandidateForFeed(feed, candidate) {
  const url = normalizeUrl(candidate?.url || "");
  const title = String(candidate?.title || "").trim();
  const cleanedTitle = cleanCandidateTitle(title, candidate?.sourceName || "");
  if (!url || !title) return false;
  if (/^(venturebeat|techcrunch|reuters|cnn|bbc|cnbc|axios)$/i.test(cleanedTitle)) return false;
  if (cleanedTitle.replace(/[^\p{L}\p{N}]+/gu, "").length < 8) return false;

  if (isGenericListingUrl(url, title)) return false;

  if (/github\.com|huggingface\.co/i.test(url)) return false;
  if (/\/video\//i.test(url)) return false;
  if (/top stories|daily digest|newsletter|watch:|live updates|squawk box|closing bell|stocks to buy now|jim cramer|morning bid|week ahead/i.test(title)) return false;

  if (
    feed.key === "ai" &&
    !/openai|anthropic|google|deepmind|mistral|meta|microsoft|nvidia|cohere|reuters|techcrunch|venturebeat|theverge|axios|businessinsider|cursor|runway|elevenlabs|perplexity/i.test(
      `${url} ${title} ${candidate?.sourceName || ""}`,
    )
  ) {
    return false;
  }

  if (feed.key === "news" && !/reuters|apnews|bbc|cnn|cnbc|npr|bloomberg|axios/i.test(url)) {
    return false;
  }

  if (feed.key === "businessTech" && !/techcrunch|venturebeat|reuters|axios|barrons|theverge|bloomberg/i.test(url)) {
    return false;
  }

  return true;
}

function isGenericListingUrl(url, title) {
  try {
    const parsed = new URL(url);
    const pathname = parsed.pathname.replace(/\/+/g, "/").toLowerCase();
    const segments = pathname.split("/").filter(Boolean);
    if (/sitemap/.test(pathname)) return true;
    if (/\/podcast\//.test(pathname)) return true;
    if (/\/news\/live\//.test(pathname)) return true;
    if (/\/live-news\//.test(pathname)) return true;
    if (/\/markets\/companies\//.test(pathname)) return true;
    if (/\/profile\/?$/.test(pathname)) return true;
    if (/\/topics?\//.test(pathname)) return true;
    if (/\/video\//.test(pathname)) return true;
    if (segments.length <= 1 && /(technology|business|world|americas|asia|markets)/.test(pathname)) return true;
    if (/today'?s latest|latest technology news|latest business news|homepage|section page|top stories|daily digest|newsletter|live updates|watch:|videos?/i.test(title)) return true;
    if (/^disruption technology news$/i.test(title)) return true;
    if (/^\([A-Z0-9.:-]+\)$/.test(title)) return true;
    if (/reuters\.com\/(technology|business|world)(\/)?$/i.test(url)) return true;
  } catch {
    return false;
  }
  return false;
}

function mergeLegacyArchive(existing, incomingItems) {
  const existingItems = Array.isArray(existing.items) ? existing.items : [];
  const mergedItems = mergeItems(existingItems, incomingItems, {
    defaultFeedKey: "ai",
    limit: 240,
  });

  return {
    updatedAt: new Date().toISOString(),
    latestBatchDate: newestDate(mergedItems),
    schedule: "每日 05:30 自动刷新并追加 5 条",
    sources: summarizeSources(mergedItems),
    items: mergedItems,
  };
}

function mergePlatformSnapshot(existing, mergedAiItems, platformDraft, refreshKnowledge) {
  const base = normalizePlatformSnapshot(existing);
  const nextFeeds = {};

  for (const feed of PLATFORM_FEEDS) {
    const existingItems = Array.isArray(base.feeds?.[feed.key]?.items) ? base.feeds[feed.key].items : [];
    let incomingItems = [];

    if (feed.key === "ai") {
      incomingItems = mergedAiItems;
    } else {
      incomingItems = platformDraft.feeds?.[feed.key] || [];
    }

    if (feed.key === "knowledge") {
      incomingItems = [];
    }

    const usableIncoming = Array.isArray(incomingItems)
      ? incomingItems
          .map((item) => normalizeItem(item, feed.key, feed.label, feed.key === "knowledge" ? "note" : "news"))
          .filter((item) => isUsableMergedItem(item))
      : [];
    const usableExisting = Array.isArray(existingItems)
      ? existingItems
          .map((item) => normalizeItem(item, feed.key, feed.label, feed.key === "knowledge" ? "note" : "news"))
          .filter((item) => isUsableMergedItem(item))
      : [];

    const sourceItems = usableIncoming.length ? usableIncoming : usableExisting;

    nextFeeds[feed.key] = {
      key: feed.key,
      label: feed.label,
      description: feed.description,
      itemCount: feed.itemCount,
      articleRange: feed.articleRange,
      searchPlans: feed.searchPlans || [],
      items: mergeRecentFeed([], sourceItems, PLATFORM_ITEM_LIMITS[feed.key]),
    };
  }

  const flattenedItems = flattenFeeds(nextFeeds);

  return {
    schemaVersion: 2,
    productName: "AI 晨报信号台",
    updatedAt: new Date().toISOString(),
    latestBatchDate: newestDate(flattenedItems),
    schedule: {
      timezone: "Asia/Shanghai",
      news: {
        runsPerDay: 4,
        windows: NEWS_SCHEDULE_WINDOWS,
        mode: "rolling",
        description: "新闻每 6 小时抓取一次，多源聚合，若无新内容则保留旧数据。",
      },
      ai: {
        runsPerDay: 1,
        windows: AI_SCHEDULE_WINDOWS,
        mode: "morning",
        description: "AI 每日 05:30 刷新一次。",
      },
      description: "AI 每日 05:30；新闻每 6 小时一次。",
    },
    sources: summarizeSources(flattenedItems),
    features: {
      auth: ["email", "gmail"],
      noteImport: ["wechat-public-url", "paste-url", "manual-note"],
      selectionActions: ["open-chat", "save-note", "summarize-selection"],
      mouseEffects: ["cursor-trail", "reactive-logo"],
    },
    feeds: nextFeeds,
    items: flattenedItems,
    collections: {
      saved: [],
      readLater: [],
      notes: [],
      inbox: [],
    },
    defaults: {
      heroFeed: "news",
      primaryPanels: ["ai", "news", "worldChina", "businessTech"],
      selectionPrompt: "选中句子后可一键发起 AI 对话或保存为笔记。",
    },
  };
}

function normalizePlatformSnapshot(raw) {
  if (!raw) {
    return createPlatformSeed();
  }

  const source = raw.feeds ? raw : createPlatformFromLegacy(raw);
  const feeds = {};

  for (const feed of PLATFORM_FEEDS) {
    const feedData = source.feeds?.[feed.key] || {};
    const items = Array.isArray(feedData.items) ? feedData.items : [];
    feeds[feed.key] = {
      key: feed.key,
      label: feed.label,
      description: feed.description,
      itemCount: feed.itemCount,
      articleRange: feed.articleRange,
      searchPlans: feed.searchPlans || [],
      items: items.map((item) => normalizeItem(item, feed.key, feed.label, feed.key === "knowledge" ? "note" : "news")),
    };
  }

  const flattenedItems = flattenFeeds(feeds);

  return {
    schemaVersion: 2,
    productName: source.productName || "AI 晨报信号台",
    updatedAt: source.updatedAt || new Date().toISOString(),
    latestBatchDate: source.latestBatchDate || newestDate(flattenedItems),
    schedule: normalizeSchedule(source.schedule),
    sources: Array.isArray(source.sources) ? source.sources : summarizeSources(flattenedItems),
    features: source.features || createPlatformSeed().features,
    feeds,
    items: flattenedItems,
    collections: source.collections || {
      saved: [],
      readLater: [],
      notes: [],
      inbox: [],
    },
    defaults: source.defaults || createPlatformSeed().defaults,
  };
}

function createPlatformFromLegacy(raw) {
  const items = Array.isArray(raw.items) ? raw.items : [];
  return {
    schemaVersion: 2,
    productName: "AI 晨报信号台",
    updatedAt: raw.updatedAt || new Date().toISOString(),
    latestBatchDate: raw.latestBatchDate || newestDate(items),
    schedule: {
      timezone: "Asia/Shanghai",
      news: {
        runsPerDay: 4,
        windows: NEWS_SCHEDULE_WINDOWS,
        mode: "rolling",
        description: "新闻每 6 小时抓取一次，多源聚合，若无新内容则保留旧数据。",
      },
      ai: {
        runsPerDay: 1,
        windows: AI_SCHEDULE_WINDOWS,
        mode: "morning",
        description: raw.schedule || "AI 每日 05:30 刷新一次。",
      },
      description: "AI 每日 05:30；新闻每 6 小时一次。",
    },
    sources: Array.isArray(raw.sources) ? raw.sources : summarizeSources(items),
    feeds: {
      ai: {
        key: "ai",
        label: "AI",
        description: AI_FEED.description,
        itemCount: AI_FEED.itemCount,
        articleRange: AI_FEED.articleRange,
        searchPlans: AI_FEED.searchPlans,
        items: items.map((item) => normalizeItem(item, "ai", "AI", "news")),
      },
      news: { key: "news", label: "综合新闻", description: "综合新闻入口", itemCount: 0, articleRange: { min: 700, max: 1400 }, searchPlans: [], items: [] },
      worldChina: { key: "worldChina", label: "世界 / 中国", description: "世界与中国新闻入口", itemCount: 0, articleRange: { min: 700, max: 1400 }, searchPlans: [], items: [] },
      trending: { key: "trending", label: "热搜 / 流行", description: "热搜与流行入口", itemCount: 0, articleRange: { min: 600, max: 1200 }, searchPlans: [], items: [] },
      businessTech: { key: "businessTech", label: "商业科技", description: "商业科技入口", itemCount: 0, articleRange: { min: 700, max: 1400 }, searchPlans: [], items: [] },
      creatorIntel: { key: "creatorIntel", label: "创作者情报", description: "创作者情报入口", itemCount: 0, articleRange: { min: 600, max: 1200 }, searchPlans: [], items: [] },
      knowledge: { key: "knowledge", label: "知识库", description: "知识库入口", itemCount: 0, articleRange: { min: 600, max: 1200 }, searchPlans: [], items: [] },
    },
    items,
    collections: {
      saved: [],
      readLater: [],
      notes: [],
      inbox: [],
    },
    defaults: {
      heroFeed: "news",
      primaryPanels: ["ai", "news", "worldChina", "businessTech"],
      selectionPrompt: "选中句子后可一键发起 AI 对话或保存为笔记。",
    },
  };
}

export function createPlatformSeed() {
  const today = toYmd(new Date());
  const seedFeeds = {
    ai: {
      key: "ai",
      label: "AI",
      description: "官方模型、代理、编程工具和基础设施更新",
      itemCount: AI_FEED.itemCount,
      articleRange: AI_FEED.articleRange,
      searchPlans: AI_FEED.searchPlans,
      items: [
        createSeedItem({
          id: 9001,
          feedKey: "ai",
          tag: "AI",
          title: "AI 板块默认展示最新模型与代理信号",
          summary: "这里会展示模型发布、开发工具、代理能力和基础设施的最新更新，作为首页最稳定的工作区入口。",
          article:
            "这是 AI 板块的默认示例内容。真正上线后，这里会自动滚动收录模型发布、开发工具、代理能力、推理基础设施和开源项目的最新变化。\n\n对于个人信息平台来说，AI 板块承担的是“快速判断技术风向”的角色。用户不需要先翻完整站点，只要看这一个板块，就能知道今天哪些模型、工具和平台值得继续追踪。\n\n等定时更新开启后，脚本会优先从官方博客、产品公告、开发者文档和高质量技术媒体中提取可验证的信息，再生成更适合阅读的中文条目。",
          takeaways: [
            "AI 板块负责追踪官方发布、代理和开发工具。",
            "这里的内容会优先强调可验证事实和产品变化。",
            "它是整站最接近技术雷达的入口。",
          ],
          sourceName: "平台示例",
          sourceUrl: "",
          publishedAt: today,
          heatReason: "默认样例，用于展示 AI 工作区的入口样式。",
          readingTime: "4 分钟",
          contentType: "news",
          status: "seed",
        }),
      ],
    },
    news: {
      key: "news",
      label: "综合新闻",
      description: "跨行业的重要新闻、政策和商业信号",
      itemCount: 2,
      articleRange: { min: 700, max: 1400 },
      searchPlans: [],
      items: [
        createSeedItem({
          id: 9002,
          feedKey: "news",
          tag: "综合新闻",
          title: "综合新闻板块会聚合当天最值得看的事实消息",
          summary: "这里会把国际、商业、科技和公共事件放在同一时间线里，方便快速刷完当天的高质量新闻。",
          article:
            "这是综合新闻板块的默认示例。正式更新后，它会承接跨行业的重要事实消息，包括政策变化、市场动态、平台调整和广义科技新闻。\n\n这个板块的目标不是堆数量，而是把“当天最重要的几件事”挑出来，减少信息噪音。用户可以在这里用最少的时间扫到大事，再决定要不要进入更细的专题页。\n\n如果后续你要做新闻版块的首页，这里应该成为默认入口之一，因为它最像一个真正可刷的新闻流。",
          takeaways: [
            "综合新闻板块聚焦跨行业事实消息。",
            "它的目标是降低噪音，而不是增加卡片数量。",
            "适合作为新闻首页的默认入口。",
          ],
          sourceName: "平台示例",
          sourceUrl: "",
          publishedAt: today,
          heatReason: "默认样例，用于展示新闻首页的基础信息架构。",
          readingTime: "4 分钟",
          contentType: "news",
          status: "seed",
        }),
      ],
    },
    worldChina: {
      key: "worldChina",
      label: "世界 / 中国",
      description: "国际局势、全球经济和中国相关动态",
      itemCount: 2,
      articleRange: { min: 700, max: 1400 },
      searchPlans: [],
      items: [
        createSeedItem({
          id: 9003,
          feedKey: "worldChina",
          tag: "世界 / 中国",
          title: "世界与中国板块会专门承接跨区域新闻",
          summary: "这里适合放国际局势、全球经济、对华政策和中国相关事实消息，帮助你快速把大局拉直。",
          article:
            "这是世界 / 中国板块的默认示例。上线后，这个板块会优先聚合国际局势、全球经济、中国政策、外交与贸易等跨区域信息。\n\n它的意义在于把视角从单点新闻扩展到区域关系，特别适合想同时关注中国和海外动态的人。你不用去多个新闻站来回切换，就能在一个视图里看懂相互影响。\n\n如果未来你要做世界和中国的专题摘要，这里可以成为一个长期固定栏目。",
          takeaways: [
            "这个板块专门处理跨区域信息。",
            "重点是把国际与中国相关动态放在一起看。",
            "适合做政策、经济和外交视角的长期观察。",
          ],
          sourceName: "平台示例",
          sourceUrl: "",
          publishedAt: today,
          heatReason: "默认样例，用于展示世界与中国专题区。",
          readingTime: "4 分钟",
          contentType: "news",
          status: "seed",
        }),
      ],
    },
    trending: {
      key: "trending",
      label: "热搜 / 流行",
      description: "事实热搜、热门话题和大众讨论焦点",
      itemCount: 1,
      articleRange: { min: 600, max: 1200 },
      searchPlans: [],
      items: [
        createSeedItem({
          id: 9004,
          feedKey: "trending",
          tag: "热搜 / 流行",
          title: "热搜板块会把最值得解释的热门话题提炼出来",
          summary: "它不是单纯堆热点标题，而是把热度背后的事实、上下文和影响一起整理好，方便快速判断。",
          article:
            "这是热搜 / 流行板块的默认示例。正式运行后，这里会把事实热搜、热门话题和大众关注焦点整理成更容易理解的条目。\n\n热搜类内容最大的风险是信息碎片化，所以这个板块会更强调“为什么热”和“热完之后会怎样”。这样用户刷新闻时不会只看到情绪和噪音，而是能把热点放回事实链条里。\n\n它适合和综合新闻并列存在：一个看大事，一个看流行信号。",
          takeaways: [
            "热搜板块要做的是解释热度，而不是放大热度。",
            "它和综合新闻并列，可以兼顾大事和大众关注。",
            "适合作为快速扫热点的轻量入口。",
          ],
          sourceName: "平台示例",
          sourceUrl: "",
          publishedAt: today,
          heatReason: "默认样例，用于展示热点流栏目。",
          readingTime: "3 分钟",
          contentType: "news",
          status: "seed",
        }),
      ],
    },
    businessTech: {
      key: "businessTech",
      label: "商业科技",
      description: "企业服务、芯片、云和创业公司的关键变化",
      itemCount: 2,
      articleRange: { min: 700, max: 1400 },
      searchPlans: [],
      items: [
        createSeedItem({
          id: 9005,
          feedKey: "businessTech",
          tag: "商业科技",
          title: "商业科技板块会优先追踪平台、芯片和创业公司变化",
          summary: "这里适合放产品、市场和融资之外更偏产业结构的内容，尤其是云、芯片、SaaS 和创业公司动态。",
          article:
            "这是商业科技板块的默认示例。上线后，它会负责承接更偏产业链和公司经营层面的内容，比如云服务、芯片、企业软件、创业公司和平台策略。\n\n这个板块的价值在于把“科技新闻”里真正能影响商业决策的部分单独拎出来。对想看行业结构变化的人来说，这比泛泛的科技列表更实用。\n\n如果以后要给你做日报、周报或者行业摘要，这个板块可以直接作为商业视角的输入。",
          takeaways: [
            "商业科技板块聚焦产业结构和公司经营变化。",
            "它比泛科技新闻更适合做决策输入。",
            "适合作为日报和周报的商业视角来源。",
          ],
          sourceName: "平台示例",
          sourceUrl: "",
          publishedAt: today,
          heatReason: "默认样例，用于展示商业科技栏目。",
          readingTime: "4 分钟",
          contentType: "news",
          status: "seed",
        }),
      ],
    },
    creatorIntel: {
      key: "creatorIntel",
      label: "创作者情报",
      description: "内容平台、创作者工具和分发变化",
      itemCount: 1,
      articleRange: { min: 600, max: 1200 },
      searchPlans: [],
      items: [
        createSeedItem({
          id: 9006,
          feedKey: "creatorIntel",
          tag: "创作者情报",
          title: "创作者板块会盯住平台分发和工具更新",
          summary: "适合放公众号、视频平台、newsletter、剪辑工具和创作者变现相关变化，帮助你判断内容风向。",
          article:
            "这是创作者情报板块的默认示例。正式运行后，它会追踪内容平台、创作者工具和分发机制的变化。\n\n如果你做内容、运营、账号增长或者个人品牌，这个板块会比泛新闻更实用，因为它直接告诉你平台规则、工具能力和分发逻辑有没有变。\n\n它也很适合和笔记功能结合：看到一条值得记录的创作者工具更新，可以直接沉淀为知识库条目。",
          takeaways: [
            "创作者板块关注平台规则和工具能力变化。",
            "它对内容生产和分发策略更有参考价值。",
            "适合和笔记与知识库联动。",
          ],
          sourceName: "平台示例",
          sourceUrl: "",
          publishedAt: today,
          heatReason: "默认样例，用于展示创作者情报栏目。",
          readingTime: "3 分钟",
          contentType: "news",
          status: "seed",
        }),
      ],
    },
    knowledge: {
      key: "knowledge",
      label: "知识库",
      description: "由新闻和摘录沉淀出的长期笔记",
      itemCount: 2,
      articleRange: { min: 600, max: 1200 },
      searchPlans: [],
      items: [
        createSeedItem({
          id: 9007,
          feedKey: "knowledge",
          tag: "知识库",
          title: "知识库会把新闻摘要沉淀成可复用笔记",
          summary: "你可以把公众号链接、新闻高亮和对话结论沉进去，形成更适合个人长期检索的知识卡片。",
          article:
            "这是知识库板块的默认示例。这个板块不是单纯收藏新闻，而是把你读到的内容变成可复用的笔记、摘要和结论。\n\n正式接入后，你可以把公众号链接、网页链接、选中的句子或者 AI 总结一并存进来，形成和人绑定的长期知识资产。\n\n对一个个人信息平台来说，知识库板块是把“刷新闻”升级成“积累认知”的关键一层。",
          takeaways: [
            "知识库板块负责把内容沉淀成长期资产。",
            "它支持链接、摘录和 AI 结论的组合存储。",
            "这是一条从资讯到知识的迁移路径。",
          ],
          sourceName: "平台示例",
          sourceUrl: "",
          publishedAt: today,
          heatReason: "默认样例，用于展示知识库栏目。",
          readingTime: "4 分钟",
          contentType: "note",
          status: "seed",
        }),
        createSeedItem({
          id: 9008,
          feedKey: "knowledge",
          tag: "知识库",
          title: "后续可以把划词问答和收藏联动起来",
          summary: "当你在文章里选中一句话时，可以直接弹出 AI 对话入口、保存为笔记，或者加入稍后读清单。",
          article:
            "这是知识库板块的第二条默认示例。它对应的是一个很实用的交互：在文章里选中某段文字后，立刻就能把这段内容发给 AI，或者一键记成笔记。\n\n这种设计可以把阅读、收藏、复盘和提问串成一个闭环，减少复制粘贴和来回跳转的成本。\n\n如果未来你真的把个人信息平台做成主入口，这种划词联动会比单纯加一个收藏按钮更有价值。",
          takeaways: [
            "划词问答可以把阅读和提问连成闭环。",
            "收藏、笔记和稍后读适合共用同一套上下文。",
            "这是知识库从“存内容”到“可操作”的关键一步。",
          ],
          sourceName: "平台示例",
          sourceUrl: "",
          publishedAt: today,
          heatReason: "默认样例，用于展示知识库的交互思路。",
          readingTime: "4 分钟",
          contentType: "note",
          status: "seed",
        }),
      ],
    },
  };

  const feeds = {};
  for (const spec of PLATFORM_FEEDS) {
    feeds[spec.key] = {
      key: spec.key,
      label: spec.label,
      description: spec.description,
      itemCount: spec.itemCount,
      articleRange: spec.articleRange,
      searchPlans: spec.searchPlans || [],
      items: seedFeeds[spec.key].items,
    };
  }

  const flattenedItems = flattenFeeds(feeds);

  return {
    schemaVersion: 2,
    productName: "AI 晨报信号台",
    updatedAt: new Date().toISOString(),
    latestBatchDate: today,
    schedule: {
      timezone: "Asia/Shanghai",
      news: {
        runsPerDay: 4,
        windows: NEWS_SCHEDULE_WINDOWS,
        mode: "rolling",
        description: "新闻每 6 小时抓取一次，多源聚合，若无新内容则保留旧数据。",
      },
      ai: {
        runsPerDay: 1,
        windows: AI_SCHEDULE_WINDOWS,
        mode: "morning",
        description: "AI 每日 05:30 刷新一次。",
      },
      description: "AI 每日 05:30；新闻每 6 小时一次。",
    },
    sources: ["OpenAI", "Reuters", "AP News", "BBC", "TechCrunch", "YouTube", "TikTok", "Substack", "Seed"],
    features: {
      auth: ["email", "gmail"],
      noteImport: ["wechat-public-url", "paste-url", "manual-note"],
      selectionActions: ["open-chat", "save-note", "summarize-selection"],
      mouseEffects: ["cursor-trail", "reactive-logo"],
    },
    feeds,
    items: flattenedItems,
    collections: {
      saved: [],
      readLater: [],
      notes: [],
      inbox: [],
    },
    defaults: {
      heroFeed: "news",
      primaryPanels: ["ai", "news", "worldChina", "businessTech"],
      selectionPrompt: "选中句子后可一键发起 AI 对话或保存为笔记。",
    },
  };
}

export function createLegacySeed() {
  return {
    updatedAt: new Date().toISOString(),
    latestBatchDate: toYmd(new Date()),
    schedule: "每日 05:30 自动刷新并追加 5 条",
    sources: ["OpenAI", "Anthropic", "Google", "GitHub"],
    items: [],
  };
}

function createSeedItem(item) {
  return {
    ...item,
    article: String(item.article || ""),
    takeaways: Array.isArray(item.takeaways) ? item.takeaways.slice(0, 3) : [],
  };
}

function textLength(value) {
  return String(value || "").replace(/\s+/g, "").trim().length;
}

function chineseCharacterCount(value) {
  return (String(value || "").match(/[\u4e00-\u9fff]/g) || []).length;
}

function alphaNumericOrChineseLength(value) {
  return (String(value || "").match(/[A-Za-z0-9\u4e00-\u9fff]/g) || []).length;
}

function isMostlyChineseText(value, options = {}) {
  const text = String(value || "").trim();
  const chinese = chineseCharacterCount(text);
  const comparable = alphaNumericOrChineseLength(text);
  const minChineseChars = Number(options.minChineseChars) || 0;
  const minRatio = Number(options.minRatio) || 0;
  if (chinese < minChineseChars) return false;
  if (!comparable) return false;
  return chinese / comparable >= minRatio;
}

function isChineseContentItem(item) {
  const title = String(item?.title || "").trim();
  const summary = String(item?.summary || "").trim();
  const article = String(item?.article || "").trim();
  return (
    isMostlyChineseText(title, { minChineseChars: 2, minRatio: 0.18 }) &&
    isMostlyChineseText(summary, { minChineseChars: 10, minRatio: 0.2 }) &&
    isMostlyChineseText(article, { minChineseChars: 220, minRatio: 0.24 })
  );
}

function minimumArticleLength(feedKey) {
  switch (String(feedKey || "").trim()) {
    case "ai":
      return 1300;
    case "news":
    case "worldChina":
    case "businessTech":
    case "trending":
    case "creatorIntel":
      return 1000;
    default:
      return 0;
  }
}

function maximumArticleLength(feedKey) {
  switch (String(feedKey || "").trim()) {
    case "ai":
    case "news":
    case "worldChina":
    case "businessTech":
    case "trending":
    case "creatorIntel":
      return DEFAULT_ARTICLE_LENGTH.max;
    default:
      return 0;
  }
}

function hasMalformedGeneratedTitle(title, sourceName = "") {
  const raw = String(title || "").trim();
  const compact = raw.replace(/[^\p{L}\p{N}\u4e00-\u9fff]+/gu, "");
  if (!raw || compact.length < 8) return true;
  if (/^(venturebeat|techcrunch|reuters|cnn|bbc|cnbc|axios|substack|github)$/i.test(raw)) return true;
  if (/^\([A-Z0-9.:-]+\)$/.test(raw)) return true;
  if (sourceName && new RegExp(`^${escapeRegex(String(sourceName).replace(/^www\./, ""))}$`, "i").test(raw)) return true;
  return false;
}

function validateItem(item, fields) {
  for (const field of fields) {
    if (!(field in item)) {
      console.warn(`Missing required field "${field}" in generated item: ${item?.title || "unknown"}`);
      return false;
    }
  }

  const feedKey = String(item?.feedKey || "").trim();
  const title = String(item?.title || "").trim();
  const summary = String(item?.summary || "").trim();
  const article = String(item?.article || "").trim();
  const sourceName = String(item?.sourceName || "").trim();
  const sourceUrl = String(item?.sourceUrl || "").trim();
  const publishedAt = String(item?.publishedAt || "").trim();
  const heatReason = String(item?.heatReason || "").trim();
  const readingTime = String(item?.readingTime || "").trim();
  const contentType = String(item?.contentType || "").trim();
  const status = String(item?.status || "").trim();
  const takeaways = Array.isArray(item?.takeaways) ? item.takeaways.map((value) => String(value || "").trim()) : [];
  const articleLength = textLength(article);
  const minLength = minimumArticleLength(feedKey);
  const maxLength = maximumArticleLength(feedKey);

  if (!title || !summary || !article || !sourceName || !sourceUrl || !publishedAt || !heatReason || !readingTime) {
    console.warn(`Generated item has empty required fields: ${title || "unknown"}`);
    return false;
  }
  if (!/^https?:\/\//i.test(sourceUrl)) {
    console.warn(`Generated item has invalid sourceUrl: ${title || sourceUrl}`);
    return false;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(publishedAt)) {
    console.warn(`Generated item has invalid publishedAt: ${title || publishedAt}`);
    return false;
  }
  if (!/^\d+\s*分钟$/.test(readingTime)) {
    console.warn(`Generated item has invalid readingTime: ${title || readingTime}`);
    return false;
  }
  if (!item?.display || typeof item.display !== "object") {
    console.warn(`Generated item missing display fields: ${title || "unknown"}`);
    return false;
  }
  if (!item.display.cardTitle || !item.display.homeLeadSummary || !item.display.homeCompactSummary || !item.display.listSummary) {
    console.warn(`Generated item has incomplete display fields: ${title || "unknown"}`);
    return false;
  }
  if (takeaways.length !== 3 || takeaways.some((value) => textLength(value) < 8)) {
    console.warn(`Generated item has invalid takeaways: ${title || "unknown"}`);
    return false;
  }
  if (feedKey === "knowledge" || !PLATFORM_FEEDS.some((feed) => feed.key === feedKey)) {
    console.warn(`Generated item has invalid feedKey: ${title || feedKey}`);
    return false;
  }
  if (contentType !== "news") {
    console.warn(`Generated item has invalid contentType: ${title || contentType}`);
    return false;
  }
  if (!["live", "curated"].includes(status)) {
    console.warn(`Generated item has invalid status: ${title || status}`);
    return false;
  }
  if (textLength(summary) < 24 || textLength(heatReason) < 12) {
    console.warn(`Generated item summary or heatReason too short: ${title || "unknown"}`);
    return false;
  }
  if (minLength && articleLength < minLength) {
    console.warn(`Generated item article too short: ${title || "unknown"} (${articleLength})`);
    return false;
  }
  if (maxLength && articleLength > maxLength) {
    console.warn(`Generated item article too long: ${title || "unknown"} (${articleLength})`);
    return false;
  }
  if (hasMalformedGeneratedTitle(title, sourceName)) {
    console.warn(`Generated item title malformed: ${title || "unknown"}`);
    return false;
  }
  if (isSyntheticScaffoldItem(item) || !isChineseContentItem(item) || isGenericListingUrl(sourceUrl, title)) {
    console.warn(`Generated item failed content quality checks: ${title || "unknown"}`);
    return false;
  }

  return true;
}

function normalizeItem(item, feedKey, defaultTag, defaultContentType) {
  const normalized = {
    id: Number(item?.id) || undefined,
    feedKey: item?.feedKey || feedKey,
    tag: item?.tag || defaultTag,
    title: String(item?.title || "").trim(),
    summary: String(item?.summary || "").trim(),
    article: String(item?.article || "").trim(),
    takeaways: Array.isArray(item?.takeaways) ? item.takeaways.map((value) => String(value)).slice(0, 3) : [],
    sourceName: String(item?.sourceName || defaultTag || "平台示例").trim(),
    sourceUrl: String(item?.sourceUrl || ""),
    publishedAt: String(item?.publishedAt || toYmd(new Date())),
    heatReason: String(item?.heatReason || "").trim(),
    readingTime: String(item?.readingTime || "4 分钟"),
    contentType: String(item?.contentType || defaultContentType || "news"),
    status: String(item?.status || "live"),
    display: normalizeDisplayFields(item?.display, item),
  };

  if (!normalized.takeaways.length) {
    normalized.takeaways = [
      normalized.summary.slice(0, 36) || normalized.title,
      normalized.heatReason || "适合继续观察",
      `来源：${normalized.sourceName}`,
    ].slice(0, 3);
  }

  if (!normalized.heatReason) {
    normalized.heatReason = `${normalized.tag} 板块条目`;
  }

  if (!normalized.id && normalized.id !== 0) {
    normalized.id = undefined;
  }

  return normalized;
}

function normalizeDisplayFields(display, item) {
  const raw = display && typeof display === "object" ? display : {};
  const base = buildDisplayFields(item);
  return {
    cardTitle: fitDisplayField(raw.cardTitle || base.cardTitle, 14, 28, { ellipsis: true }),
    homeLeadSummary: fitDisplayField(raw.homeLeadSummary || base.homeLeadSummary, 60, 110, { ellipsis: true }),
    homeCompactSummary: fitDisplayField(raw.homeCompactSummary || base.homeCompactSummary, 18, 34, { ellipsis: true }),
    listSummary: fitDisplayField(raw.listSummary || base.listSummary, 80, 160, { ellipsis: true }),
  };
}

function buildDisplayFields(item) {
  const title = cleanCandidateTitle(String(item?.title || "").trim(), item?.sourceName || "");
  const summary = String(item?.summary || "").trim();
  const article = String(item?.article || "").trim();
  const heatReason = String(item?.heatReason || "").trim();
  const takeaways = Array.isArray(item?.takeaways) ? item.takeaways.map((value) => String(value || "").trim()).filter(Boolean) : [];
  const leadSeed = [summary, heatReason, article].find(Boolean) || title;
  const listSeed = [summary, extractDisplaySentence(article, 140), heatReason].filter(Boolean).join("，") || title;
  const compactSeed = takeaways[0] || heatReason || extractDisplaySentence(summary || article, 44) || title;
  return {
    cardTitle: title || summary || "未命名内容",
    homeLeadSummary: leadSeed,
    homeCompactSummary: compactSeed,
    listSummary: listSeed,
  };
}

function extractDisplaySentence(value, maxUnits) {
  const cleaned = String(value || "")
    .replace(/\s+/g, " ")
    .replace(/^来自\s+.+?\s+的更新[:：]\s*/u, "")
    .replace(/^来源[:：]\s*/u, "")
    .trim();
  if (!cleaned) return "";
  const sentence = cleaned.split(/[。！？!?]/)[0]?.trim() || cleaned;
  return fitDisplayField(sentence, 0, maxUnits, { ellipsis: true });
}

function displayUnits(value) {
  let total = 0;
  for (const char of String(value || "").trim()) {
    total += /[\u4e00-\u9fff]/.test(char) ? 2 : 1;
  }
  return total;
}

function fitDisplayField(value, minUnits, maxUnits, options = {}) {
  const text = String(value || "").replace(/\s+/g, " ").trim();
  if (!text) return "";
  let out = "";
  for (const char of text) {
    if (displayUnits(out + char) > maxUnits) break;
    out += char;
  }
  out = out.trim().replace(/[，。、；：,.;:!?！？]+$/u, "");
  if (!out) return "";
  if (displayUnits(out) < minUnits && out.length < text.length) {
    const expanded = text.slice(0, Math.min(text.length, out.length + 20)).trim();
    if (displayUnits(expanded) <= maxUnits) {
      out = expanded;
    }
  }
  if (options.ellipsis && out.length < text.length) {
    out = `${out}…`;
  }
  return out;
}

function normalizeSchedule(schedule) {
  if (!schedule) {
    return {
      timezone: "Asia/Shanghai",
      news: {
        runsPerDay: 4,
        windows: NEWS_SCHEDULE_WINDOWS,
        mode: "rolling",
        description: "新闻每 6 小时抓取一次，多源聚合，若无新内容则保留旧数据。",
      },
      ai: {
        runsPerDay: 1,
        windows: AI_SCHEDULE_WINDOWS,
        mode: "morning",
        description: "AI 每日 05:30 刷新一次。",
      },
      description: "AI 每日 05:30；新闻每 6 小时一次。",
    };
  }

  if (typeof schedule === "string") {
    return {
      timezone: "Asia/Shanghai",
      news: {
        runsPerDay: 4,
        windows: NEWS_SCHEDULE_WINDOWS,
        mode: "rolling",
        description: "新闻每 6 小时抓取一次，多源聚合，若无新内容则保留旧数据。",
      },
      ai: {
        runsPerDay: 1,
        windows: AI_SCHEDULE_WINDOWS,
        mode: "morning",
        description: "AI 每日 05:30 刷新一次。",
      },
      description: schedule,
    };
  }

  return {
    timezone: schedule.timezone || "Asia/Shanghai",
    news: {
      runsPerDay: Number(schedule.news?.runsPerDay || schedule.runsPerDay) || 4,
      windows: Array.isArray(schedule.news?.windows) && schedule.news.windows.length
        ? schedule.news.windows
        : (Array.isArray(schedule.windows) && schedule.windows.length ? schedule.windows : NEWS_SCHEDULE_WINDOWS),
      mode: schedule.news?.mode || schedule.mode || "rolling",
      description: schedule.news?.description || "新闻每 6 小时抓取一次，多源聚合，若无新内容则保留旧数据。",
    },
    ai: {
      runsPerDay: Number(schedule.ai?.runsPerDay) || 1,
      windows: Array.isArray(schedule.ai?.windows) && schedule.ai.windows.length ? schedule.ai.windows : AI_SCHEDULE_WINDOWS,
      mode: schedule.ai?.mode || "morning",
      description: schedule.ai?.description || "AI 每日 05:30 刷新一次。",
    },
    description: schedule.description || "AI 每日 05:30；新闻每 6 小时一次。",
  };
}

function preferLiveItems(items) {
  const list = Array.isArray(items) ? items : [];
  const liveItems = list.filter((item) => String(item?.status || "").toLowerCase() === "live");
  if (liveItems.length) return liveItems;
  return list.filter((item) => !["seed", "derived"].includes(String(item?.status || "").toLowerCase()));
}

function flattenFeeds(feeds) {
  return Object.values(feeds)
    .flatMap((feed) => preferLiveItems(feed.items || []))
    .map((item) => ({ ...item }))
    .sort((left, right) => sortByDate(right.publishedAt, left.publishedAt) || Number(right.id || 0) - Number(left.id || 0));
}

function mergeRecentFeed(existingItems, incomingItems, limit) {
  const merged = mergeItems(existingItems, incomingItems, {
    defaultFeedKey: incomingItems?.[0]?.feedKey || existingItems?.[0]?.feedKey || "news",
    limit,
  });
  return merged;
}

function mergeItems(existingItems, incomingItems, options = {}) {
  const limit = Number(options.limit) || 100;
  const defaultFeedKey = options.defaultFeedKey || "news";
  const existing = Array.isArray(existingItems)
    ? existingItems
        .map((item) => normalizeItem(item, defaultFeedKey, defaultFeedKey, "news"))
        .filter((item) => isUsableMergedItem(item))
    : [];
  const incoming = Array.isArray(incomingItems)
    ? incomingItems
        .map((item) => normalizeItem(item, defaultFeedKey, defaultFeedKey, "news"))
        .filter((item) => isUsableMergedItem(item))
    : [];
  const indexBySignature = new Map(existing.map((item, index) => [signature(item), index]));
  const nextItems = [...existing];
  let nextId = getNextId(existing);

  for (const item of incoming) {
    const key = signature(item);
    if (indexBySignature.has(key)) {
      const index = indexBySignature.get(key);
      const current = nextItems[index];
      nextItems[index] = {
        ...current,
        ...item,
        id: Number(current?.id) || Number(item.id) || nextId++,
      };
      continue;
    }

    const nextItem = {
      ...item,
      id: Number(item.id) || nextId++,
    };
    indexBySignature.set(key, nextItems.length);
    nextItems.push(nextItem);
  }

  return nextItems
    .sort((left, right) => sortByDate(right.publishedAt, left.publishedAt) || Number(right.id || 0) - Number(left.id || 0))
    .slice(0, limit);
}

function isUsableMergedItem(item) {
  const feedKey = String(item?.feedKey || "");
  const title = String(item?.title || "").trim();
  const summary = String(item?.summary || "").trim();
  const article = String(item?.article || "").trim();
  const sourceUrl = String(item?.sourceUrl || "").trim();
  const sourceName = String(item?.sourceName || "").trim();
  if (!title) return false;
  if (feedKey === "knowledge") return false;
  if (/平台示例|平台归纳/i.test(sourceName)) return false;
  if (hasMalformedGeneratedTitle(title, sourceName)) return false;
  if (!summary || !article) return false;
  if (textLength(summary) < 24) return false;
  if (textLength(article) < minimumArticleLength(feedKey)) return false;
  if (maximumArticleLength(feedKey) && textLength(article) > maximumArticleLength(feedKey)) return false;
  if (!Array.isArray(item?.takeaways) || item.takeaways.length !== 3) return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(item?.publishedAt || "").trim())) return false;
  if (!/^\d+\s*分钟$/.test(String(item?.readingTime || "").trim())) return false;
  if (String(item?.contentType || "").trim() !== "news") return false;
  if (!["live", "curated"].includes(String(item?.status || "").trim())) return false;
  if (isSyntheticScaffoldItem(item)) return false;
  if (!isChineseContentItem(item)) return false;
  if (!sourceUrl) return false;
  if (isGenericListingUrl(sourceUrl, title)) return false;
  return true;
}

function signature(item) {
  return [item.feedKey || "", item.publishedAt || "", item.title || ""].join("|");
}

function getNextId(items) {
  const maxId = items.reduce((current, item) => Math.max(current, Number(item.id) || 0), 1000);
  return maxId + 1;
}

function stableNumberHash(input, modulo) {
  const text = String(input || "");
  let hash = 0;
  for (let index = 0; index < text.length; index += 1) {
    hash = (hash * 31 + text.charCodeAt(index)) % modulo;
  }
  return hash;
}

function isSyntheticScaffoldItem(item) {
  const summary = String(item?.summary || "");
  const article = String(item?.article || "");
  return (
    /^来自\s+.+\s+的更新[:：]/.test(summary) ||
    /这条内容来自.+原始标题是《/.test(article) ||
    /为了避免在 OpenAI 成稿失败时让整个新闻板块空掉/.test(article) ||
    /如果你只打算花几分钟刷这条/.test(article) ||
    /从当前抓到的网页材料看/.test(article)
  );
}

function buildCompatibilityListFromPlatform(platform) {
  const aiItems = Array.isArray(platform.feeds?.ai?.items) ? platform.feeds.ai.items : [];
  return {
    updatedAt: platform.updatedAt,
    latestBatchDate: platform.latestBatchDate,
    schedule: "每日 05:30 自动刷新并追加 5 条",
    sources: summarizeSources(aiItems),
    items: aiItems.map((item) => ({
      ...item,
      tag: item.tag || "AI",
      feedKey: "ai",
    })),
  };
}

function serializeLegacyArchive(payload) {
  return `window.AI_NEWS_DATA = ${JSON.stringify(payload, null, 2)};\n`;
}

function serializePlatformSnapshot(payload) {
  const compatibility = buildCompatibilityListFromPlatform(payload);
  return [
    `window.INFO_PLATFORM_DATA = ${JSON.stringify(payload, null, 2)};`,
    `window.AI_NEWS_DATA = ${JSON.stringify(compatibility, null, 2)};`,
    "",
  ].join("\n");
}

function normalizeLegacyArchive(raw) {
  const items = Array.isArray(raw?.items) ? raw.items : [];
  const normalizedItems = items.map((item) => normalizeItem(item, "ai", item?.tag || "AI", "news"));

  return {
    updatedAt: raw?.updatedAt || new Date().toISOString(),
    latestBatchDate: raw?.latestBatchDate || newestDate(normalizedItems),
    schedule: raw?.schedule || "每日 05:30 自动刷新并追加 5 条",
    sources: Array.isArray(raw?.sources) ? raw.sources : summarizeSources(normalizedItems),
    items: normalizedItems,
  };
}

async function loadDataset(files, fallbackFactory) {
  for (const file of files) {
    try {
      const source = await fs.readFile(file, "utf8");
      const sandbox = { window: {} };
      vm.runInNewContext(source, sandbox);
      if (sandbox.window.INFO_PLATFORM_DATA) {
        return normalizePlatformSnapshot(sandbox.window.INFO_PLATFORM_DATA);
      }
      if (sandbox.window.AI_NEWS_DATA) {
        const raw = sandbox.window.AI_NEWS_DATA;
        if (raw?.feeds) {
          return normalizePlatformSnapshot(raw);
        }
        if (raw?.items) {
          return normalizeLegacyArchive(raw);
        }
      }
    } catch {
      // ignore read errors and try next file
    }
  }

  return fallbackFactory();
}

async function enrichCandidates(candidates, limit) {
  const selected = candidates.slice(0, limit);
  const enriched = [];

  for (const candidate of selected) {
    try {
      let extraText = "";
      if (shouldFetchExtraText(candidate)) {
        try {
          extraText = await fetchPageText(candidate.url);
        } catch {
          extraText = "";
        }
      }

      enriched.push({
        ...candidate,
        content: [extraText, candidate.content].filter(Boolean).join("\n\n").slice(0, 18000),
      });
    } catch {
      enriched.push({
        ...candidate,
        content: String(candidate.content || "").slice(0, 18000),
      });
    }
  }

  return enriched;
}

async function fetchPageText(url) {
  const response = await fetchWithRetry(
    url,
    {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml",
      },
    },
    {
      timeoutMs: 8000,
      retries: 1,
    },
  );

  if (!response.ok) {
    return "";
  }

  const html = await response.text();
  return htmlToText(html).slice(0, 16000);
}

function htmlToText(html) {
  const source = String(html || "");
  const paragraphMatches = Array.from(source.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi))
    .map((match) => stripHtmlFragment(match[1]))
    .map((part) => part.trim())
    .filter((part) => part.length > 30)
    .filter((part) => !isBoilerplateFragment(part));

  if (paragraphMatches.length >= 3) {
    return paragraphMatches.join("\n\n").slice(0, 16000);
  }

  return stripHtmlFragment(source)
    .replace(/\s+/g, " ")
    .trim();
}

function stripHtmlFragment(fragment) {
  return String(fragment || "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<svg[\s\S]*?<\/svg>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, value) => String.fromCodePoint(Number(value)))
    .replace(/&(\d+);/g, (_, value) => String.fromCodePoint(Number(value)))
    .replace(/&#x([0-9a-f]+);/gi, (_, value) => String.fromCodePoint(parseInt(value, 16)))
    .replace(/&x([0-9a-f]+);/gi, (_, value) => String.fromCodePoint(parseInt(value, 16)))
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

async function tavilySearch(body) {
  const response = await fetchWithRetry(
    "https://api.tavily.com/search",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${TAVILY_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    },
    {
      timeoutMs: 20000,
      retries: 2,
    },
  );

  if (!response.ok) {
    throw new Error(`Tavily search failed: ${response.status} ${await response.text()}`);
  }

  return response.json();
}

async function callOpenAIJson(prompt) {
  let lastError = null;

  for (const model of ["gpt-5.4-mini", "gpt-4.1-mini", "gpt-4o-mini"]) {
    try {
      const response = await fetchWithRetry(
        "https://api.openai.com/v1/chat/completions",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${OPENAI_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model,
            temperature: 0.65,
            response_format: { type: "json_object" },
            messages: [
              {
                role: "system",
                content: "You are a rigorous Chinese news editor. Return valid JSON only, with no markdown fences.",
              },
              {
                role: "user",
                content: prompt,
              },
            ],
          }),
        },
        {
          timeoutMs: 45000,
          retries: 2,
        },
      );

      if (!response.ok) {
        lastError = new Error(`OpenAI ${model} failed: ${response.status} ${await response.text()}`);
        continue;
      }

      const data = await response.json();
      const text = data.choices?.[0]?.message?.content;
      if (!text) {
        lastError = new Error(`OpenAI ${model} returned no content`);
        continue;
      }

      return text;
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError || new Error("All OpenAI model attempts failed");
}

async function fetchWithRetry(url, options = {}, config = {}) {
  const timeoutMs = config.timeoutMs ?? 15000;
  const retries = config.retries ?? 1;
  let lastError = null;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      const response = await fetch(url, {
        ...options,
        signal: AbortSignal.timeout(timeoutMs),
      });
      return response;
    } catch (error) {
      lastError = error;
      if (attempt === retries) {
        throw error;
      }
      await delay(700 * (attempt + 1));
    }
  }

  throw lastError || new Error(`Request failed for ${url}`);
}

function shouldFetchExtraText(candidate) {
  const url = normalizeUrl(candidate?.url || "");
  if (!url) return false;
  if (isGenericListingUrl(url, candidate?.title || "")) return false;
  const content = String(candidate?.content || "");
  if (content.length < 5000) return true;
  return /reuters\.com|techcrunch\.com|venturebeat\.com|openai\.com|anthropic\.com|mistral\.ai|cnbc\.com|apnews\.com|cnn\.com|bbc\.com|theverge\.com/i.test(url);
}

function normalizeUrl(url) {
  if (!url) return "";
  try {
    const parsed = new URL(url);
    parsed.hash = "";
    return parsed.toString();
  } catch {
    return "";
  }
}

function extractSourceName(url) {
  try {
    const { hostname } = new URL(url);
    return hostname.replace(/^www\./, "");
  } catch {
    return "unknown";
  }
}

function newestDate(items) {
  return items.reduce((latest, item) => (item.publishedAt > latest ? item.publishedAt : latest), "");
}

function summarizeSources(items) {
  return uniqueStrings(items.map((item) => item.sourceName).filter(Boolean)).slice(0, 12);
}

function uniqueStrings(values) {
  return Array.from(new Set(values));
}

function escapeRegex(value) {
  return String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function sortByDate(right, left) {
  const rightMatch = String(right || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  const leftMatch = String(left || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!rightMatch || !leftMatch) {
    return String(right || "").localeCompare(String(left || ""));
  }
  return String(right).localeCompare(String(left));
}

function delay(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function toYmd(date) {
  return date.toISOString().slice(0, 10);
}

async function writeFileIfChanged(filePath, contents) {
  try {
    const current = await fs.readFile(filePath, "utf8");
    if (current === contents) {
      return false;
    }
  } catch {
    // file does not exist yet
  }

  await fs.writeFile(filePath, contents, "utf8");
  return true;
}

function ensureEnv(mode = "full-morning") {
  const missing = [];
  if (!TAVILY_API_KEY) missing.push("TAVILY_API_KEY");
  if (mode === "full-morning" && !OPENAI_API_KEY) {
    console.warn("OPENAI_API_KEY missing; generation will rely on deterministic synthesis fallback.");
  }
  if (missing.length) {
    throw new Error(`Missing required environment variables: ${missing.join(", ")}`);
  }
}
