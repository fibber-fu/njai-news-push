(function bootstrapArticle() {
  const payload = window.AI_NEWS_DATA;
  const shell = document.getElementById("article-shell");
  const id = getIdFromPath();
  const item = payload?.items?.find((entry) => String(entry.id) === id);

  if (!item) {
    shell.innerHTML = '<div class="empty-state">没有找到这篇文章。</div>';
    return;
  }

  const storage = createStorage();
  const readIds = storage.getSet("ai_insights_read_ids");
  const readKeys = storage.getSet("ai_insights_read_keys");
  const bookmarkIds = storage.getSet("ai_insights_bookmark_ids");
  readIds.add(id);
  readKeys.add(getArticleStableKey(item));
  storage.setSet("ai_insights_read_ids", readIds);
  storage.setSet("ai_insights_read_keys", readKeys);

  const articleBlocks = String(item.article || "")
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => {
      const className = /^[一二三四五六七八九十0-9]+[、.]/.test(block) ? "section" : "";
      return `<p class="${className}">${escapeHtml(block)}</p>`;
    })
    .join("");

  shell.innerHTML = `
    <article class="article-layout">
      <aside class="article-sidebar">
        <div class="side-box tone-blue">
          <div class="sidebar-label">文章编号</div>
          <div class="article-side-value">${escapeHtml(id)}</div>
        </div>
        <div class="side-box tone-purple">
          <div class="sidebar-label">发布时间</div>
          <div class="article-side-value">${escapeHtml(item.publishedAt)}</div>
        </div>
        <div class="side-box">
          <h4>核心要点</h4>
          <ul class="takeaway-list">
            ${(item.takeaways || []).map((point) => `<li>${escapeHtml(point)}</li>`).join("")}
          </ul>
        </div>
        <div class="side-box">
          <h4>操作</h4>
          <div class="article-action-group">
            <button class="bookmark-button ${bookmarkIds.has(id) ? "is-active" : ""}" id="article-bookmark">${bookmarkIds.has(id) ? "取消收藏" : "收藏文章"}</button>
            <a class="back-link" href="/ai-insights/">返回列表</a>
          </div>
        </div>
      </aside>
      <section class="article-content-card">
        <div class="article-header">
          <div class="card-meta">
            <span class="card-date">${escapeHtml(item.publishedAt)}</span>
            <span class="card-dot"></span>
            <span class="card-source">${escapeHtml(item.sourceName || "未标注来源")}</span>
            <span class="status-pill read">已读</span>
            ${bookmarkIds.has(id) ? '<span class="status-pill bookmark">已收藏</span>' : ""}
          </div>
          <div class="card-topline article-tags">
            <span class="tag-pill">${escapeHtml(item.tag || "AI")}</span>
          </div>
          <h2 class="article-title">${escapeHtml(item.title)}</h2>
          <p class="article-summary">${escapeHtml(item.summary)}</p>
        </div>
        <div class="prose">${articleBlocks}</div>
        <div class="article-source-row">
          <span>原始来源</span>
          <a class="source-link" target="_blank" rel="noreferrer" href="${escapeAttr(item.sourceUrl || "#")}">${escapeHtml(item.sourceUrl || "#")}</a>
        </div>
      </section>
    </article>
  `;

  document.getElementById("article-bookmark")?.addEventListener("click", () => {
    const nextBookmarks = storage.getSet("ai_insights_bookmark_ids");
    if (nextBookmarks.has(id)) {
      nextBookmarks.delete(id);
    } else {
      nextBookmarks.add(id);
    }
    storage.setSet("ai_insights_bookmark_ids", nextBookmarks);
    window.location.reload();
  });
})();

function getIdFromPath() {
  const segments = window.location.pathname.split("/").filter(Boolean);
  return segments[segments.length - 1];
}

function createStorage() {
  return {
    getSet(key) {
      try {
        const raw = localStorage.getItem(key);
        const parsed = raw ? JSON.parse(raw) : [];
        return new Set(Array.isArray(parsed) ? parsed.map(String) : []);
      } catch {
        return new Set();
      }
    },
    setSet(key, value) {
      localStorage.setItem(key, JSON.stringify(Array.from(value)));
    },
  };
}

function getArticleStableKey(item) {
  const sourceUrl = String(item?.sourceUrl || "").trim().toLowerCase();
  if (sourceUrl) return `url:${sourceUrl}`;
  const title = String(item?.title || "").trim().toLowerCase();
  const publishedAt = String(item?.publishedAt || "").trim();
  return `meta:${publishedAt}:${title}`;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function escapeAttr(value) {
  return escapeHtml(value).replaceAll("\n", " ");
}
