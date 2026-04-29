(function bootstrapPortalCore() {
  const STORAGE_PREFIX = "ai-portal";
  const CLOUD_SESSION_KEY = `${STORAGE_PREFIX}:cloud-session`;
  const DEFAULT_FEEDS = ["all", "ai", "news", "highlights", "knowledge", "favorites", "later", "insights"];
  const SECTION_LABELS = {
    all: "全部",
    ai: "AI",
    news: "新闻",
    highlights: "摘录",
    knowledge: "知识库",
    favorites: "收藏",
    later: "稍后读",
    insights: "洞察",
  };
  const SECTION_ICONS = {
    all: "A",
    ai: "AI",
    news: "N",
    highlights: "H",
    knowledge: "K",
    favorites: "F",
    later: "L",
    insights: "I",
  };

  const FEATURE_CATALOG = [
    {
      id: "identity",
      title: "邮箱身份",
      copy: "用本地邮箱区分你的收藏、笔记和阅读状态。",
    },
    {
      id: "filters",
      title: "语义筛选",
      copy: "按板块、热度、来源和未读状态快速切流。",
    },
    {
      id: "favorites",
      title: "收藏夹",
      copy: "把值得回看的内容固定进个人知识流。",
    },
    {
      id: "later",
      title: "稍后读",
      copy: "把不想错过但暂时没时间消化的文章先放一边。",
    },
    {
      id: "notes",
      title: "笔记剪藏",
      copy: "把公众号链接、摘录和想法整理成网页内笔记。",
    },
    {
      id: "selection-ai",
      title: "划词 AI",
      copy: "在文章里选中一句，直接调出追问和总结入口。",
    },
    {
      id: "share-card",
      title: "摘句分享图",
      copy: "把选中的那句话做成可导出的分享卡，上下文自动弱化。",
    },
    {
      id: "radar",
      title: "热点雷达",
      copy: "自动汇总来源、热词、板块和阅读节奏。",
    },
    {
      id: "timeline",
      title: "六次同步",
      copy: "把一天拆成多个抓取窗口，降低漏看概率。",
    },
    {
      id: "source-map",
      title: "来源地图",
      copy: "把不同新闻源、官方博客和热搜聚合到同一页。",
    },
    {
      id: "search",
      title: "全局搜索",
      copy: "标题、摘要、原文、笔记和收藏一起搜。",
    },
    {
      id: "actions",
      title: "快捷动作",
      copy: "一键标记已读、复制、收藏、转笔记。",
    },
    {
      id: "future",
      title: "可插拔 AI",
      copy: "预留你自己的模型接口，后面直接接聊天服务。",
    },
  ];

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
    const feedKey = String(item?.kind || item?.feedKey || "").trim();
    const titleRatio = feedKey === "ai" ? 0.12 : 0.18;
    const summaryRatio = feedKey === "ai" ? 0.16 : 0.2;
    const articleRatio = feedKey === "ai" ? 0.18 : 0.24;
    return (
      isMostlyChineseText(title, { minChineseChars: 2, minRatio: titleRatio }) &&
      isMostlyChineseText(summary, { minChineseChars: 10, minRatio: summaryRatio }) &&
      isMostlyChineseText(article, { minChineseChars: 220, minRatio: articleRatio })
    );
  }

  function minimumArticleLengthForFeed(feedKey) {
    switch (String(feedKey || "").trim()) {
      case "ai":
      case "news":
      case "worldChina":
      case "trending":
      case "businessTech":
      case "creatorIntel":
        return 1000;
      default:
        return 0;
    }
  }

  function hasMalformedTitle(title) {
    const raw = String(title || "").trim();
    const compact = raw.replace(/[^\p{L}\p{N}\u4e00-\u9fff]+/gu, "");
    if (!raw || compact.length < 8) return true;
    if (/^(venturebeat|techcrunch|reuters|cnn|bbc|cnbc|axios|substack|github)$/i.test(raw)) return true;
    if (/^\([A-Z0-9.:-]+\)$/.test(raw)) return true;
    return false;
  }

  function isScaffoldArticleText(text) {
    return /这条内容来自.+原始标题是《|为了避免在 OpenAI 成稿失败时让整个新闻板块空掉|如果你只打算花几分钟刷这条|从当前抓到的网页材料看|平台示例|平台归纳/i.test(
      String(text || ""),
    );
  }

  function isRenderableContentItem(item) {
    const source = item && typeof item === "object" ? item : {};
    const feedKey = String(source.kind || source.feedKey || "").trim();
    const title = String(source.title || "").trim();
    const summary = String(source.summary || "").trim();
    const article = String(source.article || "").trim();
    const sourceName = String(source.sourceName || "").trim();
    const sourceUrl = String(source.sourceUrl || "").trim();
    const requiredLength = minimumArticleLengthForFeed(feedKey);

    if (!title || !summary || !article || !sourceUrl) return false;
    if (feedKey === "knowledge") return false;
    if (/平台示例|平台归纳/i.test(sourceName)) return false;
    if (hasMalformedTitle(title)) return false;
    if (textLength(summary) < 24) return false;
    if (textLength(article) < requiredLength) return false;
    if (isScaffoldArticleText(`${summary}\n${article}`)) return false;
    if (!isChineseContentItem(source)) return false;
    return true;
  }

  function normalizePayload(payload) {
    const source = payload && typeof payload === "object" ? payload : {};
    const feedEntries = Array.isArray(source.feeds)
      ? source.feeds
      : source.feeds && typeof source.feeds === "object"
        ? Object.values(source.feeds)
        : [];
    const feedItems = feedEntries.flatMap((feed) =>
      Array.isArray(feed?.items)
        ? feed.items.map((item) => ({
            ...item,
            feedKey: item?.feedKey || feed?.key || feed?.id || "",
            deck: item?.deck || feed?.label || feed?.name || "",
          }))
        : [],
    );
    // When compatibility blocks provide top-level items (for example AI_NEWS_DATA),
    // keep them, but never let them hide feed-based items from platform-data.js.
    const rawItems = [
      ...(Array.isArray(source.items) ? source.items : []),
      ...feedItems,
    ];
    const items = dedupeByStableKey(filterRenderableItems(rawItems))
      .map((item, index) => normalizeItem(item, index))
      .filter((item) => isRenderableContentItem(item));
    const sources = uniqueStrings([
      ...(Array.isArray(source.sources) ? source.sources : []),
      ...items.map((item) => item.sourceName).filter(Boolean),
    ]).filter((entry) => items.some((item) => item.sourceName === entry));
    const schedule = normalizeSchedule(source.schedule);
    const liveFeedIds = collectLiveFeedIds(feedEntries);

    return {
      productName: source.productName || source.siteName || "Neural Junction",
      updatedAt: source.updatedAt || "",
      latestBatchDate: source.latestBatchDate || newestDate(items),
      schedule,
      sources,
      features: source.features || {},
      liveFeedIds,
      feedEntries: feedEntries.map((feed) => ({
        key: feed?.key || feed?.id || "",
        label: feed?.label || feed?.name || "",
        description: feed?.description || "",
      })),
      items,
    };
  }

  function collectLiveFeedIds(feedEntries) {
    const map = {};
    for (const feed of Array.isArray(feedEntries) ? feedEntries : []) {
      const key = String(feed?.key || feed?.id || "").trim();
      if (!key) continue;
      const ids = Array.isArray(feed?.items)
        ? feed.items
            .filter((item) => String(item?.status || "").toLowerCase() === "live")
            .map((item) => String(item?.id || "").trim())
            .filter(Boolean)
        : [];
      if (ids.length) map[key] = ids;
    }
    return map;
  }

  function combinePayloads(...payloads) {
    const sources = payloads.filter((entry) => entry && typeof entry === "object");
    if (!sources.length) return {};
    if (sources.length === 1) return sources[0];

    const mergedFeeds = {};
    const mergedItems = [];
    const mergedSources = [];
    let productName = "";
    let updatedAt = "";
    let latestBatchDate = "";
    let schedule = null;
    let features = {};

    for (const payload of sources) {
      if (!productName) productName = payload.productName || payload.siteName || "";
      if (!schedule && payload.schedule) schedule = payload.schedule;
      if (String(payload.updatedAt || "") > String(updatedAt || "")) updatedAt = String(payload.updatedAt || "");
      if (String(payload.latestBatchDate || "") > String(latestBatchDate || "")) latestBatchDate = String(payload.latestBatchDate || "");
      features = { ...features, ...(payload.features && typeof payload.features === "object" ? payload.features : {}) };
      mergedSources.push(...(Array.isArray(payload.sources) ? payload.sources : []));

      if (Array.isArray(payload.items)) mergedItems.push(...payload.items);

      if (payload.feeds && typeof payload.feeds === "object" && !Array.isArray(payload.feeds)) {
        for (const [key, feed] of Object.entries(payload.feeds)) {
          if (!mergedFeeds[key]) {
            mergedFeeds[key] = { ...feed, items: Array.isArray(feed?.items) ? [...feed.items] : [] };
          } else if (Array.isArray(feed?.items)) {
            mergedFeeds[key].items = [...(mergedFeeds[key].items || []), ...feed.items];
          }
        }
      }
    }

    const filteredItems = filterRenderableItems(mergedItems);
    for (const feed of Object.values(mergedFeeds)) {
      if (Array.isArray(feed.items)) feed.items = filterRenderableItems(feed.items);
    }

    return {
      productName: productName || "Neural Junction",
      updatedAt,
      latestBatchDate,
      schedule,
      sources: uniqueStrings(mergedSources),
      features,
      feeds: mergedFeeds,
      items: filteredItems,
    };
  }

  function normalizeItem(item, index) {
    const source = item && typeof item === "object" ? item : {};
    const publishedAt = String(source.publishedAt || source.updatedAt || "").slice(0, 10);
    const title = String(source.title || source.summary || "未命名内容").trim();
    const sourceUrl = String(source.sourceUrl || "").trim();
    const sourceName = String(source.sourceName || inferSourceName(sourceUrl)).trim();
    const tag = String(source.tag || source.category || inferTag(source, sourceName, title)).trim();
    const kind = String(source.kind || source.feedKey || inferKind(tag, sourceName, title)).trim();
    const id = String(source.id || index + 1);
    const article = String(source.article || source.summary || "").trim();

    return {
      ...source,
      id,
      kind,
      tag: tag || "新闻",
      title,
      summary: String(source.summary || "").trim(),
      article,
      display: normalizeDisplay(source.display, source),
      sourceName: sourceName || "未标注来源",
      sourceUrl,
      publishedAt,
      readingTime: String(source.readingTime || "5 分钟"),
      takeaways: Array.isArray(source.takeaways) ? source.takeaways.slice(0, 3) : [],
      heatReason: String(source.heatReason || "近期值得关注").trim(),
      deck: String(source.deck || inferDeck(kind)).trim(),
      feedKey: String(source.feedKey || kind || "").trim(),
    };
  }

  function normalizeDisplay(display, source = {}) {
    const payload = display && typeof display === "object" ? display : {};
    const fallbackTitle = String(source.title || source.summary || "").trim();
    const fallbackSummary = String(source.summary || source.heatReason || "").trim();
    return {
      cardTitle: String(payload.cardTitle || fallbackTitle).trim(),
      homeLeadSummary: String(payload.homeLeadSummary || fallbackSummary).trim(),
      homeCompactSummary: String(payload.homeCompactSummary || "").trim(),
      listSummary: String(payload.listSummary || fallbackSummary).trim(),
    };
  }

  function inferTag(item, sourceName, title) {
    const text = `${sourceName} ${title}`.toLowerCase();
    if (/(github|cursor|codex|code|api|sdk|model|agent)/.test(text)) return "AI";
    if (/(world|china|reuters|news|economy|market|policy)/.test(text)) return "新闻";
    if (/(note|clip|knowledge|book|read|memo)/.test(text)) return "知识库";
    return "新闻";
  }

  function inferKind(tag, sourceName, title) {
    const text = `${tag} ${sourceName} ${title}`.toLowerCase();
    if (/(收藏|bookmark|saved|favor)/.test(text)) return "favorites";
    if (/(稍后|later|queue|read later)/.test(text)) return "later";
    if (/(知识库|note|memo|book|clip|公众号|article)/.test(text)) return "knowledge";
    if (/(趋势|洞察|radar|insight|热搜|trend)/.test(text)) return "insights";
    if (/(新闻|world|china|reuters|bbc|cnn|nytimes|techcrunch|theverge|axios)/.test(text)) return "news";
    return "ai";
  }

  function inferDeck(kind) {
    switch (kind) {
      case "ai":
        return "AI 板块";
      case "news":
        return "新闻版块";
      case "worldChina":
        return "世界 / 中国";
      case "trending":
        return "热搜 / 流行";
      case "businessTech":
        return "商业科技";
      case "creatorIntel":
        return "创作者情报";
      case "knowledge":
        return "知识库";
      case "favorites":
        return "收藏夹";
      case "later":
        return "稍后读";
      case "insights":
        return "洞察";
      default:
        return "AI 板块";
    }
  }

  function inferSourceName(url) {
    try {
      const parsed = new URL(url);
      return parsed.hostname.replace(/^www\./, "");
    } catch {
      return "未标注来源";
    }
  }

  function getCurrentEmail() {
    return localStorage.getItem(storageKey("identity")) || "";
  }

  function setCurrentEmail(email) {
    localStorage.setItem(storageKey("identity"), String(email || "").trim().toLowerCase());
  }

  function loadProfile(email) {
    const safeEmail = normalizeEmail(email);
    if (!safeEmail) return defaultProfile("");
    try {
      const raw = localStorage.getItem(profileKey(safeEmail));
      if (!raw) return defaultProfile(safeEmail);
      const parsed = JSON.parse(raw);
      return normalizeSyncedProfile(parsed, safeEmail);
    } catch {
      return defaultProfile(safeEmail);
    }
  }

  function saveProfile(email, profile) {
    const safeEmail = normalizeEmail(email);
    if (!safeEmail) return;
    localStorage.setItem(profileKey(safeEmail), JSON.stringify(normalizeSyncedProfile(profile, safeEmail)));
  }

  function defaultProfile(email) {
    const safeEmail = normalizeEmail(email);
    return {
      email: safeEmail,
      name: safeEmail ? safeEmail.split("@")[0] : "访客",
      avatarSeed: safeEmail || "guest",
      createdAt: nowISO(),
      favorites: [],
      later: [],
      read: [],
      highlights: [],
      notes: [],
      promptThreads: {},
      clipDraft: {
        title: "",
        sourceUrl: "",
        sourceName: "",
        content: "",
        tags: "",
        aiSummary: "",
      },
      preferences: {
        activeView: "all",
        query: "",
        sort: "fresh",
        onlyUnread: false,
        chatEndpoint: "",
      },
    };
  }

  function mergeProfile(base, next) {
    const source = next && typeof next === "object" ? next : {};
    return {
      ...base,
      ...source,
      favorites: normalizeStringArray(source.favorites),
      later: normalizeStringArray(source.later),
      read: normalizeStringArray(source.read),
      highlights: Array.isArray(source.highlights) ? source.highlights.map(normalizeHighlight).filter(Boolean) : [],
      notes: Array.isArray(source.notes) ? source.notes.map(normalizeNote).filter(Boolean) : [],
      promptThreads: normalizeThreads(source.promptThreads),
      clipDraft: {
        ...base.clipDraft,
        ...(source.clipDraft && typeof source.clipDraft === "object" ? source.clipDraft : {}),
      },
      preferences: {
        ...base.preferences,
        ...(source.preferences && typeof source.preferences === "object" ? source.preferences : {}),
      },
    };
  }

  function normalizeThreads(threads) {
    if (!threads || typeof threads !== "object") return {};
    return Object.fromEntries(
      Object.entries(threads).map(([key, value]) => [
        key,
        Array.isArray(value)
          ? value.map((entry) => ({
              role: entry?.role === "assistant" ? "assistant" : "user",
              content: String(entry?.content || ""),
              createdAt: String(entry?.createdAt || nowISO()),
            }))
          : [],
      ]),
    );
  }

  function normalizeNote(note, index) {
    if (!note || typeof note !== "object") return null;
    const excerpt = String(note.excerpt || note.quote || note.selection || "").trim();
    const articleTitle = String(note.articleTitle || note.sourceTitle || "").trim();
    const title = String(note.title || articleTitle || excerpt || note.heading || "未命名笔记").trim();
    if (!title) return null;
    return {
      id: String(note.id || `note-${index + 1}`),
      title,
      body: String(note.body || note.content || "").trim(),
      sourceUrl: String(note.sourceUrl || "").trim(),
      sourceName: String(note.sourceName || "").trim(),
      articleId: String(note.articleId || ""),
      articleTitle,
      excerpt,
      contextBefore: String(note.contextBefore || "").trim(),
      contextAfter: String(note.contextAfter || "").trim(),
      aiSummary: String(note.aiSummary || note.summary || "").trim(),
      tags: normalizeTags(note.tags || note.tagList || ""),
      createdAt: String(note.createdAt || nowISO()),
      updatedAt: String(note.updatedAt || note.createdAt || nowISO()),
      kind: String(note.kind || "clip"),
    };
  }

  function normalizeHighlight(highlight, index) {
    if (!highlight || typeof highlight !== "object") return null;
    const quote = String(highlight.quote || highlight.selection || "").trim();
    if (!quote) return null;
    return {
      id: String(highlight.id || `highlight-${index + 1}`),
      quote,
      articleId: String(highlight.articleId || ""),
      articleTitle: String(highlight.articleTitle || highlight.title || "未标注文章"),
      sourceName: String(highlight.sourceName || ""),
      sourceUrl: String(highlight.sourceUrl || ""),
      note: String(highlight.note || ""),
      tags: normalizeTags(highlight.tags || ""),
      contextBefore: String(highlight.contextBefore || ""),
      contextAfter: String(highlight.contextAfter || ""),
      createdAt: String(highlight.createdAt || nowISO()),
      updatedAt: String(highlight.updatedAt || highlight.createdAt || nowISO()),
    };
  }

  function normalizeTags(value) {
    if (Array.isArray(value)) return uniqueStrings(value.map((item) => String(item).trim()).filter(Boolean));
    return uniqueStrings(
      String(value || "")
        .split(/[,\u3001/| ]+/)
        .map((item) => item.trim())
        .filter(Boolean),
    );
  }

  function normalizeStringArray(value) {
    return uniqueStrings((Array.isArray(value) ? value : []).map((item) => String(item).trim()).filter(Boolean));
  }

  function buildInsightPack(items, profile) {
    const sourceCounts = new Map();
    const tagCounts = new Map();
    const dayCounts = new Map();
    let recentCount = 0;

    for (const item of items) {
      const source = item.sourceName || "未标注来源";
      const tag = item.tag || "新闻";
      const day = String(item.publishedAt || "").slice(0, 10);
      sourceCounts.set(source, (sourceCounts.get(source) || 0) + 1);
      tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1);
      if (day) dayCounts.set(day, (dayCounts.get(day) || 0) + 1);
      if (isRead(item, profile)) recentCount += 1;
    }

    const topSources = sortedEntries(sourceCounts);
    const topTags = sortedEntries(tagCounts);
    const timeline = sortedEntries(dayCounts);
    return {
      total: items.length,
      sourceCount: sourceCounts.size,
      readCount: profile.read.length,
      favoriteCount: profile.favorites.length,
      laterCount: profile.later.length,
      noteCount: profile.notes.length,
      highlightCount: Array.isArray(profile.highlights) ? profile.highlights.length : 0,
      recentCount,
      topSources,
      topTags,
      timeline,
    };
  }

  function normalizeSchedule(schedule) {
    if (schedule && typeof schedule === "object") {
      if (schedule.description) return schedule.description;
      if (schedule.news || schedule.ai) {
        const newsWindows = Array.isArray(schedule.news?.windows) ? schedule.news.windows.join(" / ") : "";
        const aiWindows = Array.isArray(schedule.ai?.windows) ? schedule.ai.windows.join(" / ") : "";
        return [aiWindows ? `AI ${aiWindows}` : "", newsWindows ? `新闻 ${newsWindows}` : ""].filter(Boolean).join(" · ") || "每日多次同步";
      }
      return Array.isArray(schedule.windows) ? schedule.windows.join(" / ") : "每日多次同步";
    }
    return schedule || "AI 每日 05:30；新闻每 6 小时一次";
  }

  function dedupeByStableKey(items) {
    const seen = new Set();
    const next = [];

    for (const item of Array.isArray(items) ? items : []) {
      const stable = `${String(item?.id || "")}|${String(item?.sourceUrl || "")}|${String(item?.title || "")}|${String(item?.publishedAt || "")}`;
      if (seen.has(stable)) continue;
      seen.add(stable);
      next.push(item);
    }

    return next;
  }

  function filterRenderableItems(items) {
    return (Array.isArray(items) ? items : []).filter((item) => !["seed", "derived"].includes(String(item?.status || "").toLowerCase()));
  }

  function sortedEntries(map) {
    return Array.from(map.entries())
      .map(([label, count]) => ({ label, count }))
      .sort((left, right) => right.count - left.count || left.label.localeCompare(right.label, "zh-CN"));
  }

  function normalizeSourceUrl(value) {
    const raw = String(value || "").trim();
    if (!raw) return "";
    try {
      const parsed = new URL(raw, window.location.href);
      if (!/^https?:$/i.test(parsed.protocol)) return raw;
      parsed.hash = "";
      parsed.hostname = parsed.hostname.toLowerCase();
      parsed.pathname = parsed.pathname.replace(/\/+$/, "") || "/";
      return `${parsed.protocol}//${parsed.host}${parsed.pathname}${parsed.search}`;
    } catch {
      return raw;
    }
  }

  function articleStableKey(item) {
    const title = String(item?.title || "").trim().toLowerCase();
    const publishedAt = String(item?.publishedAt || "").trim();
    return `meta:${publishedAt}:${title}`;
  }

  function canonicalArticleKey(item) {
    const normalizedUrl = normalizeSourceUrl(item?.sourceUrl || "");
    if (normalizedUrl) return `url:${normalizedUrl}`;
    const fallback = articleStableKey(item);
    if (fallback !== "meta::") return fallback;
    const id = String(item?.id || "").trim();
    return id ? `id:${id}` : "";
  }

  function articleStateKeys(item) {
    const id = String(item?.id || "").trim();
    return uniqueStrings([
      canonicalArticleKey(item),
      articleStableKey(item),
      id,
      id ? `id:${id}` : "",
      normalizeSourceUrl(item?.sourceUrl || ""),
    ].filter(Boolean));
  }

  function hasArticleState(list, item) {
    const bucket = new Set(normalizeStringArray(list));
    return articleStateKeys(item).some((key) => bucket.has(String(key)));
  }

  function removeArticleState(list, item) {
    const aliases = new Set(articleStateKeys(item));
    return normalizeStringArray(list).filter((entry) => !aliases.has(String(entry)));
  }

  function addArticleState(list, item) {
    const next = removeArticleState(list, item);
    const canonical = canonicalArticleKey(item);
    if (!canonical) return next;
    next.push(canonical);
    return uniqueStrings(next);
  }

  function toggleArticleState(list, item) {
    return hasArticleState(list, item) ? removeArticleState(list, item) : addArticleState(list, item);
  }

  function resolveStateEntryToCanonical(entry, items) {
    const needle = String(entry || "").trim();
    if (!needle) return "";
    const matched = (Array.isArray(items) ? items : []).find((item) => articleStateKeys(item).includes(needle));
    return matched ? canonicalArticleKey(matched) : needle;
  }

  function canonicalizeStateList(list, items) {
    return uniqueStrings(normalizeStringArray(list).map((entry) => resolveStateEntryToCanonical(entry, items)).filter(Boolean));
  }

  function canonicalizeProfileState(profile, items) {
    if (!profile || typeof profile !== "object") return profile;
    profile.favorites = canonicalizeStateList(profile.favorites, items);
    profile.later = canonicalizeStateList(profile.later, items);
    profile.read = canonicalizeStateList(profile.read, items);
    return profile;
  }

  function normalizeSyncedProfile(profile, fallbackEmail = "", fallbackName = "") {
    const safeEmail = normalizeEmail(profile?.email || fallbackEmail || "");
    const base = defaultProfile(safeEmail);
    const merged = mergeProfile(base, {
      ...(profile && typeof profile === "object" ? profile : {}),
      email: safeEmail,
    });
    if (safeEmail) {
      merged.email = safeEmail;
      merged.avatarSeed = merged.avatarSeed || safeEmail;
      const resolvedName = String(merged.name || fallbackName || safeEmail.split("@")[0] || "访客").trim();
      merged.name = resolvedName || "访客";
    } else if (fallbackName) {
      merged.name = String(fallbackName).trim() || merged.name;
    }
    return merged;
  }

  function isEmptyProfile(profile) {
    const source = normalizeSyncedProfile(profile, profile?.email || "");
    const draft = source.clipDraft && typeof source.clipDraft === "object" ? source.clipDraft : {};
    return !(
      source.favorites.length ||
      source.later.length ||
      source.read.length ||
      source.notes.length ||
      source.highlights.length ||
      Object.keys(source.promptThreads || {}).some((key) => Array.isArray(source.promptThreads[key]) && source.promptThreads[key].length) ||
      Object.values(draft).some((value) => String(value || "").trim())
    );
  }

  function isRead(item, profile) {
    return hasArticleState(profile.read, item);
  }

  function isFavorite(item, profile) {
    return hasArticleState(profile.favorites, item);
  }

  function isLater(item, profile) {
    return hasArticleState(profile.later, item);
  }

  function addUnique(list, value) {
    const next = new Set(list);
    next.add(String(value));
    return Array.from(next);
  }

  function removeValue(list, value) {
    const target = String(value);
    return list.filter((entry) => String(entry) !== target);
  }

  function toggleValue(list, value) {
    const target = String(value);
    const exists = list.some((entry) => String(entry) === target);
    return exists ? removeValue(list, target) : addUnique(list, target);
  }

  function normalizeEmail(value) {
    return String(value || "").trim().toLowerCase();
  }

  function profileKey(email) {
    return storageKey(`profile:${normalizeEmail(email)}`);
  }

  function storageKey(name) {
    return `${STORAGE_PREFIX}:${name}`;
  }

  function defaultStateBundle() {
    const email = getCurrentEmail();
    const profile = loadProfile(email);
    return { email, profile };
  }

  function loadState() {
    return defaultStateBundle();
  }

  function saveState(bundle) {
    setCurrentEmail(bundle.email);
    saveProfile(bundle.email, bundle.profile);
  }

  function loadCloudSession() {
    try {
      const raw = localStorage.getItem(CLOUD_SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.token || !parsed.email) return null;
      return {
        token: String(parsed.token),
        email: normalizeEmail(parsed.email),
        apiBase: resolveApiBase(parsed.apiBase),
        createdAt: String(parsed.createdAt || nowISO()),
      };
    } catch {
      return null;
    }
  }

  function saveCloudSession(session) {
    if (!session || !session.token || !session.email) return;
    const normalized = {
      token: String(session.token),
      email: normalizeEmail(session.email),
      apiBase: resolveApiBase(session.apiBase),
      createdAt: String(session.createdAt || nowISO()),
    };
    localStorage.setItem(CLOUD_SESSION_KEY, JSON.stringify(normalized));
  }

  function clearCloudSession() {
    localStorage.removeItem(CLOUD_SESSION_KEY);
  }

  function upsertNote(profile, note) {
    const next = normalizeNote(note) || note;
    const id = String(next.id || `note-${Date.now()}`);
    const merged = {
      ...next,
      id,
      updatedAt: nowISO(),
    };
    const index = profile.notes.findIndex((entry) => String(entry.id) === id);
    if (index >= 0) {
      profile.notes.splice(index, 1, merged);
    } else {
      profile.notes.unshift(merged);
    }
    return profile;
  }

  function upsertHighlight(profile, highlight) {
    const next = normalizeHighlight(highlight) || highlight;
    const id = String(next.id || `highlight-${Date.now()}`);
    const merged = {
      ...next,
      id,
      updatedAt: nowISO(),
    };
    const index = profile.highlights.findIndex((entry) => String(entry.id) === id);
    if (index >= 0) {
      profile.highlights.splice(index, 1, merged);
    } else {
      profile.highlights.unshift(merged);
    }
    return profile;
  }

  function removeHighlight(profile, highlightId) {
    profile.highlights = profile.highlights.filter((entry) => String(entry.id) !== String(highlightId));
    return profile;
  }

  function removeNote(profile, noteId) {
    profile.notes = profile.notes.filter((entry) => String(entry.id) !== String(noteId));
    return profile;
  }

  function ensureThread(profile, threadId) {
    const key = String(threadId);
    if (!Array.isArray(profile.promptThreads[key])) {
      profile.promptThreads[key] = [];
    }
    return profile.promptThreads[key];
  }

  function pushThreadMessage(profile, threadId, message) {
    const thread = ensureThread(profile, threadId);
    thread.push({
      role: message.role === "assistant" ? "assistant" : "user",
      content: String(message.content || ""),
      createdAt: String(message.createdAt || nowISO()),
    });
    return profile;
  }

  function mergeProfilesForSync(localProfile, remoteProfile) {
    return normalizeSyncedProfile(remoteProfile, remoteProfile?.email || localProfile?.email || "", remoteProfile?.name || localProfile?.name || "");
  }

  function mergeThreads(leftThreads, rightThreads) {
    const keys = new Set([...Object.keys(leftThreads || {}), ...Object.keys(rightThreads || {})]);
    const merged = {};
    for (const key of keys) {
      const left = Array.isArray(leftThreads?.[key]) ? leftThreads[key] : [];
      const right = Array.isArray(rightThreads?.[key]) ? rightThreads[key] : [];
      merged[key] = [...left, ...right].sort((a, b) => String(a.createdAt || "").localeCompare(String(b.createdAt || "")));
    }
    return merged;
  }

  function mergeTimedEntries(leftEntries, rightEntries) {
    const merged = new Map();
    for (const entry of [...(Array.isArray(leftEntries) ? leftEntries : []), ...(Array.isArray(rightEntries) ? rightEntries : [])]) {
      const current = merged.get(String(entry.id));
      if (!current || String(entry.updatedAt || entry.createdAt || "") > String(current.updatedAt || current.createdAt || "")) {
        merged.set(String(entry.id), entry);
      }
    }
    return Array.from(merged.values()).sort((a, b) => String(b.updatedAt || b.createdAt || "").localeCompare(String(a.updatedAt || a.createdAt || "")));
  }

  async function requestEmailCode(email, name = "", apiBase, scene = "register") {
    return postJson(`${resolveApiBase(apiBase)}/api/auth/request-code`, {
      email: normalizeEmail(email),
      name: String(name || "").trim(),
      scene: String(scene || "register").trim(),
    });
  }

  async function registerAccount({ name, email, code, password, apiBase }) {
    return postJson(`${resolveApiBase(apiBase)}/api/auth/register`, {
      name: String(name || "").trim(),
      email: normalizeEmail(email),
      code: String(code || "").trim(),
      password: String(password || ""),
    });
  }

  async function loginAccount({ account, password, apiBase }) {
    return postJson(`${resolveApiBase(apiBase)}/api/auth/login`, {
      account: String(account || "").trim(),
      password: String(password || ""),
    });
  }

  async function verifyEmailCode({ email, code, name, apiBase }) {
    return postJson(`${resolveApiBase(apiBase)}/api/auth/verify-code`, {
      email: normalizeEmail(email),
      code: String(code || "").trim(),
      name: String(name || "").trim(),
    });
  }

  async function logoutAccount(session) {
    return postJson(`${resolveApiBase(session?.apiBase)}/api/auth/logout`, {}, session?.token);
  }

  async function fetchCloudProfile(session) {
    return getJson(`${resolveApiBase(session?.apiBase)}/api/sync/profile`, session?.token);
  }

  async function pushCloudProfile(session, profile) {
    return postJson(
      `${resolveApiBase(session?.apiBase)}/api/sync/profile`,
      { profile },
      session?.token,
    );
  }

  function selectionPrompt(item, selection, mode) {
    const selected = String(selection || "").trim();
    const headline = String(item?.title || "这篇内容").trim();
    const summary = String(item?.summary || "").trim();
    const actions = {
      summarize: "请用三句话总结选中的内容，并指出它和整篇文章的关系。",
      challenge: "请从反方角度挑出这段话里最可能被忽略的风险、前提和局限。",
      extend: "请基于这段话继续往下延伸 3 个值得追问的问题。",
      action: "请把这段话转成我可以执行的 3 条行动建议。",
    };
    return [
      `你正在处理一篇中文信息流内容。`,
      `文章标题：${headline}`,
      summary ? `文章摘要：${summary}` : "",
      selected ? `选中的句子：${selected}` : "",
      actions[mode] || actions.summarize,
      "输出要求：回答尽量简洁，先给结论，再给理由。若有不确定，请直接标明不确定。",
    ]
      .filter(Boolean)
      .join("\n");
  }

  function buildNoteFromClip(clip, sourceArticle) {
    const title = String(clip.title || sourceArticle?.title || "未命名剪藏").trim();
    const body = String(clip.content || sourceArticle?.summary || "").trim();
    const sourceUrl = String(clip.sourceUrl || sourceArticle?.sourceUrl || "").trim();
    const sourceName = String(clip.sourceName || sourceArticle?.sourceName || "").trim();
    const aiSummary = String(clip.aiSummary || "").trim();
    const tags = normalizeTags(clip.tags);
    return {
      id: clip.id || `clip-${Date.now()}`,
      title,
      body,
      sourceUrl,
      sourceName,
      articleId: String(sourceArticle?.id || ""),
      aiSummary,
      tags,
      kind: "clip",
      createdAt: nowISO(),
      updatedAt: nowISO(),
    };
  }

  function buildSelectionNote(item, selection, noteBody = "", options = {}) {
    const excerpt = String(selection || "").trim();
    const context = selectionContext(item?.article || item?.summary || "", excerpt);
    return {
      id: options.id || `selection-note-${item?.id || "item"}-${Date.now()}`,
      title: String(options.title || item?.title || excerpt || "选句批注").trim(),
      body: String(noteBody || "").trim(),
      sourceUrl: String(options.sourceUrl || getPublicSourceUrl(item) || ""),
      sourceName: String(options.sourceName || item?.sourceName || "").trim(),
      articleId: String(item?.id || ""),
      articleTitle: String(item?.title || "未标注文章").trim(),
      excerpt,
      contextBefore: context.before,
      contextAfter: context.after,
      tags: normalizeTags(options.tags || [item?.tag, item?.deck, "批注"].filter(Boolean)),
      kind: "selection-note",
      createdAt: String(options.createdAt || nowISO()),
      updatedAt: String(options.updatedAt || nowISO()),
    };
  }

  function buildHighlightFromSelection(item, selection, note = "") {
    const context = selectionContext(item?.article || item?.summary || "", selection);
    return {
      id: `highlight-${item?.id || "item"}-${Date.now()}`,
      quote: String(selection || "").trim(),
      articleId: String(item?.id || ""),
      articleTitle: String(item?.title || "未标注文章"),
      sourceName: String(item?.sourceName || ""),
      sourceUrl: String(getPublicSourceUrl(item) || ""),
      note: String(note || ""),
      tags: normalizeTags([item?.tag, item?.deck].filter(Boolean)),
      contextBefore: context.before,
      contextAfter: context.after,
      createdAt: nowISO(),
      updatedAt: nowISO(),
    };
  }

  function buildDailyPicks(items, profile) {
    const scored = (Array.isArray(items) ? items : [])
      .filter((item) => isEligibleDailyPick(item))
      .map((item) => ({
        item,
        score: scoreDailyPick(item, profile),
      }))
      .sort((left, right) => right.score - left.score || String(right.item.publishedAt).localeCompare(String(left.item.publishedAt)));

    const picks = [];
    const seenKinds = new Set();

    for (const entry of scored) {
      const kind = entry.item.kind || entry.item.feedKey || "news";
      if (picks.length < 2 && !seenKinds.has(kind)) {
        picks.push(entry.item);
        seenKinds.add(kind);
        continue;
      }
      if (picks.length < 3 && !picks.some((item) => String(item.id) === String(entry.item.id))) {
        picks.push(entry.item);
      }
      if (picks.length === 3) break;
    }

    return picks.slice(0, 3);
  }

  function isEligibleDailyPick(item) {
    const kind = String(item?.kind || item?.feedKey || "").trim();
    const status = String(item?.status || "").toLowerCase();
    const sourceName = String(item?.sourceName || "");
    if (!String(item?.sourceUrl || "").trim()) return false;
    if (["knowledge", "insights", "favorites", "later"].includes(kind)) return false;
    if (status && status !== "live") return false;
    if (/平台示例|平台归纳/.test(sourceName)) return false;
    return true;
  }

  function scoreDailyPick(item, profile) {
    let score = 0;
    const publishedAt = String(item?.publishedAt || "");
    const dateScore = publishedAt ? Number(publishedAt.replaceAll("-", "")) : 0;
    score += dateScore;
    if (!isRead(item, profile)) score += 50000000;
    if (isFavorite(item, profile)) score += 15000000;
    if ((item?.kind || item?.feedKey) === "ai") score += 6000000;
    if ((item?.kind || item?.feedKey) === "news") score += 5000000;
    if (String(item?.heatReason || "").length > 12) score += 1000000;
    return score;
  }

  function getArticleUrl(item) {
    const id = encodeURIComponent(String(item?.id || ""));
    if (window.location.pathname.includes("/ai-insights/")) {
      return `./${id}/`;
    }
    return `./article.html?id=${id}`;
  }

  function getHomeUrl() {
    if (window.location.pathname.includes("/ai-insights/")) {
      return "../";
    }
    return "./index.html";
  }

  function getPublicSourceUrl(item) {
    const sourceUrl = String(item?.sourceUrl || "").trim();
    if (sourceUrl) return sourceUrl;
    return getArticleUrl(item);
  }

  function shortDate(value) {
    const match = String(value || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!match) return String(value || "未知");
    return `${match[2]}-${match[3]}`;
  }

  function formatDateTime(value) {
    if (!value) return "未更新";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    return new Intl.DateTimeFormat("zh-CN", {
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(date);
  }

  function formatLongDate(value) {
    if (!value) return "未标注";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    return new Intl.DateTimeFormat("zh-CN", {
      year: "numeric",
      month: "long",
      day: "numeric",
    }).format(date);
  }

  function formatSchedule(schedule) {
    if (!schedule) return "AI 每日 05:30；新闻每 6 小时一次";
    if (typeof schedule === "string") return schedule;
    if (Array.isArray(schedule)) return schedule.join(" / ");
    if (typeof schedule !== "object") return String(schedule);

    if (schedule.ai || schedule.news) {
      const aiWindows = Array.isArray(schedule.ai?.windows) ? schedule.ai.windows.join(" / ") : "";
      const newsWindows = Array.isArray(schedule.news?.windows) ? schedule.news.windows.join(" / ") : "";
      const parts = [];
      if (aiWindows) parts.push(`AI ${aiWindows}`);
      if (newsWindows) parts.push(`新闻 ${newsWindows}`);
      if (schedule.description) parts.push(String(schedule.description));
      return parts.join(" · ") || "AI 每日 05:30；新闻每 6 小时一次";
    }

    const parts = [];
    if (schedule.runsPerDay) parts.push(`${schedule.runsPerDay} 次/日`);
    if (schedule.mode) parts.push(String(schedule.mode));
    if (Array.isArray(schedule.windows) && schedule.windows.length) parts.push(schedule.windows.join(" / "));
    if (schedule.description) parts.push(String(schedule.description));
    return parts.join(" · ") || "AI 每日 05:30；新闻每 6 小时一次";
  }

  function getScheduleWindows(schedule) {
    if (!schedule) return [];
    if (Array.isArray(schedule)) return schedule.map((item) => String(item));
    if (typeof schedule === "object" && (schedule.ai || schedule.news)) {
      return uniqueStrings([
        ...(Array.isArray(schedule.ai?.windows) ? schedule.ai.windows.map((item) => String(item)) : []),
        ...(Array.isArray(schedule.news?.windows) ? schedule.news.windows.map((item) => String(item)) : []),
      ]);
    }
    if (typeof schedule === "object" && Array.isArray(schedule.windows)) {
      return schedule.windows.map((item) => String(item));
    }
    return String(schedule)
      .match(/\b\d{2}:\d{2}\b/g)
      ?.map((item) => String(item)) || [];
  }

  function uniqueStrings(values) {
    return Array.from(new Set(values.map((value) => String(value).trim()).filter(Boolean)));
  }

  function newestDate(items) {
    return items.reduce((latest, item) => {
      const current = String(item?.publishedAt || "");
      return current > latest ? current : latest;
    }, "");
  }

  function splitArticleBlocks(article) {
    return String(article || "")
      .split(/\n{2,}/)
      .map((block) => block.trim())
      .filter(Boolean)
      .map((block) => ({
        text: block,
        heading: /^[一二三四五六七八九十0-9]+[、.]/.test(block),
      }));
  }

  function selectionContext(article, selection) {
    const body = String(article || "").replace(/\s+/g, " ").trim();
    const chosen = String(selection || "").replace(/\s+/g, " ").trim();
    if (!body || !chosen) {
      return {
        before: "",
        focus: chosen,
        after: "",
      };
    }

    const index = body.indexOf(chosen);
    if (index < 0) {
      return {
        before: body.slice(0, 40),
        focus: chosen,
        after: body.slice(40, 100),
      };
    }

    return {
      before: body.slice(Math.max(0, index - 42), index).trim(),
      focus: chosen,
      after: body.slice(index + chosen.length, index + chosen.length + 52).trim(),
    };
  }

  function buildReaderProxyUrl(url) {
    const safe = String(url || "").trim();
    if (!safe) return "";
    return `https://r.jina.ai/http://${safe.replace(/^https?:\/\//, "")}`;
  }

  function getRuntimeConfigValue(key) {
    if (typeof window === "undefined" || !window.NEURAL_JUNCTION_CONFIG || typeof window.NEURAL_JUNCTION_CONFIG !== "object") {
      return "";
    }
    return String(window.NEURAL_JUNCTION_CONFIG[key] || "").trim();
  }

  function normalizeResolvedApiBase(apiBase, hostedApiBase = "") {
    const raw = String(apiBase || "").trim();
    if (!raw) return "";
    try {
      const parsed = new URL(raw, typeof window !== "undefined" ? window.location.origin : "http://127.0.0.1");
      const host = String(parsed.hostname || "").trim();
      if (
        hostedApiBase &&
        (/^(127\.0\.0\.1|localhost)$/i.test(host) ||
          /^192\.168\./.test(host) ||
          /\.pages\.dev$/i.test(host) ||
          /\.workers\.dev$/i.test(host) ||
          /^admin\.njai\.tech$/i.test(host) ||
          /^www\.njai\.tech$/i.test(host) ||
          /^njai\.tech$/i.test(host))
      ) {
        return hostedApiBase;
      }
      return parsed.origin.replace(/\/$/, "");
    } catch {
      return hostedApiBase || raw.replace(/\/$/, "");
    }
  }

  function resolveApiBase(apiBase) {
    const hostedApiBase =
      typeof window !== "undefined" && /(^|\.)njai\.tech$/i.test(String(window.location.hostname || ""))
        ? getRuntimeConfigValue("publicApiBase") || "https://api.njai.tech"
        : "";
    const raw = normalizeResolvedApiBase(apiBase, hostedApiBase);
    if (raw) return raw;
    const runtimeApiBase = normalizeResolvedApiBase(getRuntimeConfigValue("apiBase"), hostedApiBase);
    if (runtimeApiBase) return runtimeApiBase;
    if (
      typeof window !== "undefined" &&
      /^https?:$/.test(window.location.protocol) &&
      /^(|8787|443|80)$/.test(String(window.location.port || "")) &&
      !/\.pages\.dev$/i.test(String(window.location.hostname || "")) &&
      !/\.workers\.dev$/i.test(String(window.location.hostname || ""))
    ) {
      if (/^api\.njai\.tech$/i.test(String(window.location.hostname || ""))) {
        return window.location.origin;
      }
      if (/(^|\.)njai\.tech$/i.test(String(window.location.hostname || ""))) {
        return "https://api.njai.tech";
      }
      return window.location.origin;
    }
    return "http://127.0.0.1:8787";
  }

  async function postJson(url, body, token = "") {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
    });
    return parseJsonResponse(response);
  }

  async function getJson(url, token = "") {
    const response = await fetch(url, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    return parseJsonResponse(response);
  }

  async function parseJsonResponse(response) {
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(data.error || data.message || `HTTP ${response.status}`);
      error.status = response.status;
      error.payload = data;
      throw error;
    }
    return data;
  }

  function escapeHtml(value) {
    return decodeHtmlEntities(String(value ?? ""))
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");
  }

  function escapeAttr(value) {
    return escapeHtml(value).replaceAll("\n", " ");
  }

  function decodeHtmlEntities(value) {
    return String(value ?? "")
      .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
      .replace(/&(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
      .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
      .replace(/&x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
      .replaceAll("&nbsp;", " ")
      .replaceAll("&amp;", "&")
      .replaceAll("&quot;", '"')
      .replaceAll("&#39;", "'")
      .replaceAll("&lt;", "<")
      .replaceAll("&gt;", ">");
  }

  function nowISO() {
    return new Date().toISOString();
  }

  window.PortalCore = {
    DEFAULT_FEEDS,
    FEATURE_CATALOG,
    SECTION_LABELS,
    SECTION_ICONS,
    normalizePayload,
    combinePayloads,
    loadState,
    saveState,
    loadCloudSession,
    saveCloudSession,
    clearCloudSession,
    defaultProfile,
    loadProfile,
    saveProfile,
    setCurrentEmail,
    getCurrentEmail,
    canonicalArticleKey,
    articleStableKey,
    articleStateKeys,
    isRead,
    isFavorite,
    isLater,
    addUnique,
    removeValue,
    toggleValue,
    addArticleState,
    removeArticleState,
    toggleArticleState,
    canonicalizeProfileState,
    normalizeSyncedProfile,
    isEmptyProfile,
    upsertNote,
    removeNote,
    upsertHighlight,
    removeHighlight,
    pushThreadMessage,
    mergeProfilesForSync,
    requestEmailCode,
    registerAccount,
    loginAccount,
    verifyEmailCode,
    logoutAccount,
    fetchCloudProfile,
    pushCloudProfile,
    selectionPrompt,
    isRenderableContentItem,
    minimumArticleLengthForFeed,
    textLength,
    buildNoteFromClip,
    buildSelectionNote,
    buildHighlightFromSelection,
    buildDailyPicks,
    buildInsightPack,
    getArticleUrl,
    getHomeUrl,
    getPublicSourceUrl,
    shortDate,
    formatDateTime,
    formatLongDate,
    formatSchedule,
    getScheduleWindows,
    splitArticleBlocks,
    selectionContext,
    buildReaderProxyUrl,
    resolveApiBase,
    escapeHtml,
    escapeAttr,
    uniqueStrings,
    normalizeTags,
    normalizeEmail,
    inferKind,
  };
})();
