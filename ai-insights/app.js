(function bootstrap() {
  const payload = window.AI_NEWS_DATA;
  const topbarStats = document.getElementById("topbar-stats");
  const metaRow = document.getElementById("meta-row");
  const navList = document.getElementById("nav-list");
  const newsList = document.getElementById("news-list");
  const searchInput = document.getElementById("search-input");
  const toggleRead = document.getElementById("toggle-read");

  if (!payload || !Array.isArray(payload.items) || payload.items.length === 0) {
    newsList.innerHTML = '<div class="empty-state">当前还没有可展示的新闻数据。</div>';
    return;
  }

  const storage = createStorage();
  const state = {
    query: "",
    hideRead: false,
    readIds: storage.getSet("ai_insights_read_ids"),
    readKeys: storage.getSet("ai_insights_read_keys"),
    bookmarkIds: storage.getSet("ai_insights_bookmark_ids"),
  };

  topbarStats.innerHTML = renderStats(payload, state);
  metaRow.innerHTML = [
    metaPill("总文章数", `${payload.items.length} 篇`),
    metaPill("最新批次", payload.latestBatchDate || "未标注"),
    metaPill("站点路径", "/ai-insights/编号/"),
  ].join("");

  searchInput.addEventListener("input", () => {
    state.query = searchInput.value.trim().toLowerCase();
    render();
  });

  toggleRead.addEventListener("click", () => {
    state.hideRead = !state.hideRead;
    render();
  });

  navList.addEventListener("click", (event) => {
    const button = event.target.closest("[data-id]");
    if (!button) return;
    const id = button.getAttribute("data-id");
    markRead(id);
    openArticle(id);
  });

  newsList.addEventListener("click", (event) => {
    const bookmarkButton = event.target.closest("[data-bookmark-id]");
    if (bookmarkButton) {
      const id = bookmarkButton.getAttribute("data-bookmark-id");
      toggleBookmark(id);
      return;
    }

    const readLink = event.target.closest("[data-read-id]");
    if (readLink) {
      const id = readLink.getAttribute("data-read-id");
      markRead(id);
      renderStatsOnly();
    }
  });

  render();

  function render() {
    const filteredItems = payload.items.filter((item) => {
      const haystack = `${item.title} ${item.summary} ${item.tag}`.toLowerCase();
      const matchesQuery = !state.query || haystack.includes(state.query);
      const matchesRead = !state.hideRead || !isRead(item, state);
      return matchesQuery && matchesRead;
    });

    toggleRead.classList.toggle("is-active", state.hideRead);
    toggleRead.textContent = state.hideRead ? "显示已读" : "隐藏已读";

    navList.innerHTML = filteredItems.length
      ? filteredItems.map((item, index) => renderNavItem(item, index, state)).join("")
      : '<div class="empty-state small">没有匹配当前条件的条目。</div>';

    newsList.innerHTML = filteredItems.length
      ? filteredItems.map((item, index) => renderCard(item, state, index === 0)).join("")
      : '<div class="empty-state">没有匹配当前条件的条目。</div>';

    renderStatsOnly();
  }

  function renderStatsOnly() {
    topbarStats.innerHTML = renderStats(payload, state);
  }

  function markRead(id) {
    if (!id) return;
    const item = payload.items.find((entry) => String(entry.id) === String(id));
    if (!item) return;
    const legacyId = String(id);
    const stableKey = getArticleStableKey(item);
    state.readIds.add(legacyId);
    state.readKeys.add(stableKey);
    storage.setSet("ai_insights_read_ids", state.readIds);
    storage.setSet("ai_insights_read_keys", state.readKeys);
  }

  function toggleBookmark(id) {
    if (!id) return;
    const key = String(id);
    if (state.bookmarkIds.has(key)) {
      state.bookmarkIds.delete(key);
    } else {
      state.bookmarkIds.add(key);
    }
    storage.setSet("ai_insights_bookmark_ids", state.bookmarkIds);
    render();
  }
})();

function renderStats(payload, state) {
  const unreadCount = payload.items.filter((item) => !isRead(item, state)).length;
  return [
    statCard("总归档", `${payload.items.length} 篇`),
    statCard("未读", `${unreadCount} 篇`),
    statCard("收藏", `${state.bookmarkIds.size} 篇`),
  ].join("");
}

function renderNavItem(item, index, state) {
  const id = String(item.id);
  const read = isRead(item, state);
  const bookmarked = state.bookmarkIds.has(id);
  return `
    <button class="nav-item ${read ? "is-read" : ""}" data-id="${escapeAttr(id)}">
      <div class="nav-item-top">
        <span class="nav-date">${escapeHtml(shortDate(item.publishedAt))}</span>
        <span class="nav-order">${String(index + 1).padStart(2, "0")}</span>
      </div>
      <div class="nav-title">${escapeHtml(item.title)}</div>
      <div class="nav-meta">
        <span>${escapeHtml(item.tag || "AI")}</span>
        ${read ? '<span class="status-read">已读</span>' : ""}
        ${bookmarked ? '<span class="status-bookmark">收藏</span>' : ""}
      </div>
    </button>
  `;
}

function renderCard(item, state, featured) {
  const id = String(item.id);
  const read = isRead(item, state);
  const bookmarked = state.bookmarkIds.has(id);
  const takeaways = (item.takeaways || [])
    .slice(0, 2)
    .map((point) => `<span>${escapeHtml(point)}</span>`)
    .join("");

  return `
    <article class="news-card ${read ? "is-read" : ""}">
      <div class="news-card-inner ${featured ? "is-featured" : ""}">
        <div class="card-meta">
          <span class="card-date">${escapeHtml(item.publishedAt || "未标注时间")}</span>
          <span class="card-dot"></span>
          <span class="card-source">${escapeHtml(item.sourceName || "未标注来源")}</span>
          ${read ? '<span class="status-pill read">已读</span>' : ""}
          ${bookmarked ? '<span class="status-pill bookmark">已收藏</span>' : ""}
        </div>
        <div class="card-head">
          <div class="card-main">
            <div class="card-topline">
              <span class="tag-pill">${escapeHtml(item.tag || "AI")}</span>
            </div>
            <h3 class="news-title">
              <a class="title-link" href="/ai-insights/${encodeURIComponent(id)}/" target="_blank" rel="noreferrer" data-read-id="${escapeAttr(id)}">${escapeHtml(item.title)}</a>
            </h3>
            <p class="news-summary">${escapeHtml(item.summary)}</p>
          </div>
          <div class="heat-box">${escapeHtml(item.heatReason || "近期热度较高")}</div>
        </div>
        <div class="card-footer">
          <div class="mini-takeaways">${takeaways}</div>
          <div class="card-actions">
            <button class="bookmark-button ${bookmarked ? "is-active" : ""}" data-bookmark-id="${escapeAttr(id)}">${bookmarked ? "取消收藏" : "收藏"}</button>
            <a class="read-more-link" href="/ai-insights/${encodeURIComponent(id)}/" target="_blank" rel="noreferrer" data-read-id="${escapeAttr(id)}">阅读全文</a>
          </div>
        </div>
      </div>
    </article>
  `;
}

function statCard(label, value) {
  return `<div class="stat-card"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`;
}

function metaPill(label, value) {
  return `<div class="meta-pill"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`;
}

function shortDate(value) {
  const match = String(value || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return value || "未知";
  return `${match[2]}-${match[3]}`;
}

function openArticle(id) {
  window.open(`/ai-insights/${encodeURIComponent(id)}/`, "_blank", "noopener,noreferrer");
}

function isRead(item, state) {
  const legacyId = String(item.id);
  const stableKey = getArticleStableKey(item);
  if (state.readIds.has(legacyId)) {
    state.readKeys.add(stableKey);
    return true;
  }
  return state.readKeys.has(stableKey);
}

function getArticleStableKey(item) {
  const sourceUrl = String(item?.sourceUrl || "").trim().toLowerCase();
  if (sourceUrl) return `url:${sourceUrl}`;
  const title = String(item?.title || "").trim().toLowerCase();
  const publishedAt = String(item?.publishedAt || "").trim();
  return `meta:${publishedAt}:${title}`;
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
