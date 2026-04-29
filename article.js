(function bootstrapPortalArticle() {
  const core = window.PortalCore;
  const BRAND_NAME = "Neural Junction";
  const shell = document.getElementById("article-shell");
  const cursor = document.getElementById("portal-cursor");
  const toastRoot = document.getElementById("toast-root");
  const bundle = core.loadState();
  const payload = core.normalizePayload(core.combinePayloads(window.INFO_PLATFORM_DATA || {}, window.AI_NEWS_DATA || {}));
  const initialProfile = core.normalizeSyncedProfile(bundle.profile, bundle.email);
  core.canonicalizeProfileState(initialProfile, payload.items);
  const resolvedRecord = resolveRequestedRecord(initialProfile);
  const id = resolvedRecord.articleId;
  const note = resolvedRecord.note;
  const item = resolvedRecord.item;
  const state = {
    email: bundle.email,
    profile: initialProfile,
    cloudSession: core.loadCloudSession(),
    selection: "",
    activeNoteId: "",
    aiPending: false,
    articleAiPending: false,
    aiDraftMessage: null,
    articleAiDraftMessage: null,
    endpoint: defaultArticleAiEndpoint(bundle.cloudSession || core.loadCloudSession()),
    threadId: `article:${id}`,
    articleThreadId: `article-full:${id}`,
  };
  const isNoteArticle = Boolean(note);

  if (!shell) return;

  if (!item) {
    shell.innerHTML = '<div class="empty-state">没有找到这篇文章。</div>';
    return;
  }

  state.profile = core.normalizeSyncedProfile(state.profile, state.email);
  core.canonicalizeProfileState(state.profile, payload.items);
  if (state.email) {
    core.saveState({ email: state.email, profile: state.profile });
  }

  markRead();
  shell.innerHTML = renderShell(item);
  initHeroTitleFit();
  bindStaticActions();
  hydrateAIThread();
  hydrateArticleAIThread();
  hydrateNoteDialog();
  initSelectionFX();
  initCursorFX();
  renderThread();
  renderArticleAIThread();
  renderSharePreview();
  updateSelectionPanels();
  void bootstrapCloudSession();

  function renderShell(article) {
    const isFav = core.isFavorite(article, state.profile);
    const isLater = core.isLater(article, state.profile);
    const sourceHref = articleSourceUrl();
    const backHref = isNoteArticle ? "./section.html?view=knowledge" : core.getHomeUrl();
    const backLabel = isNoteArticle ? "返回知识库" : "返回信息流";
    const sourceLabel = sourceHref ? "原始来源" : "来源说明";
    const sourceContent = sourceHref
      ? `<a class="source-link" href="${escapeAttr(sourceHref)}" target="_blank" rel="noreferrer">${escapeHtml(sourceHref)}</a>`
      : `<span class="source-link source-link-static">${escapeHtml(article.sourceName || "本地知识条目")}</span>`;

    return `
      <div class="article-shell-inner">
        <header class="article-hero">
          <div class="article-topbar">
            <div class="brand-block">
              <p class="brand-kicker">${escapeHtml(isNoteArticle ? "KNOWLEDGE WORKSPACE" : "ARTICLE WORKSPACE")}</p>
              <h1>${escapeHtml(article.title)}</h1>
            </div>
            <a class="back-link" href="${escapeAttr(backHref)}">${escapeHtml(backLabel)}</a>
          </div>
          <div class="article-meta-strip">
            <span class="metric-pill">${escapeHtml(article.tag || "新闻")}</span>
            <span class="metric-pill">${escapeHtml(article.sourceName || "未标注来源")}</span>
            <span class="metric-pill">${escapeHtml(article.publishedAt || "未标注时间")}</span>
          </div>
        </header>

        <section class="panel article-panel article-main-panel">
          <div class="section-head section-head-split">
            <div>
              <h2>${escapeHtml(article.title)}</h2>
              <p>${escapeHtml(article.summary)}</p>
            </div>
            <div class="section-head-metrics">
              <button class="action-chip ${isFav ? "is-active" : ""}" type="button" data-action="toggle-favorite">${isFav ? "已收藏" : "收藏"}</button>
              <button class="action-chip ${isLater ? "is-active" : ""}" type="button" data-action="toggle-later">${isLater ? "稍后读中" : "加入稍后读"}</button>
              <button class="action-chip" type="button" data-action="copy-link">复制来源</button>
              <button class="action-chip" type="button" data-action="open-article-ai-modal">问 AI</button>
            </div>
          </div>

          <div class="article-source-row">
            <span>${escapeHtml(sourceLabel)}</span>
            ${sourceContent}
          </div>

          <div class="prose article-prose" id="article-prose">
            ${renderAnnotatedBlocks(article.article)}
          </div>

          ${(article.takeaways || []).length
            ? `
              <section class="article-inline-notes">
                <div class="section-head">
                  <div>
                    <h2>核心要点</h2>
                    <p>右键选句再写批注，正文里有批注的句子会直接显示波浪线。</p>
                  </div>
                </div>
                <div class="takeaway-list">
                  ${(article.takeaways || []).map((point) => `<div class="takeaway-item">${escapeHtml(point)}</div>`).join("")}
                </div>
              </section>
            `
            : ""}

          ${isNoteArticle && String(article.aiSummary || "").trim()
            ? `
              <section class="article-inline-notes article-ai-summary-card">
                <div class="section-head">
                  <div>
                    <h2>AI 概括</h2>
                    <p>这是保存这条剪藏时生成的提要，用来帮你快速回想全文结构。</p>
                  </div>
                </div>
                <div class="article-ai-summary-body">${escapeHtml(article.aiSummary)}</div>
              </section>
            `
            : ""}
        </section>
      </div>

      <div class="selection-context-menu" id="selection-menu" hidden>
        <button class="selection-menu-item" type="button" data-action="copy-selection">复制</button>
        <button class="selection-menu-item" type="button" data-action="open-ai-modal">AI 对话</button>
        <button class="selection-menu-item" type="button" data-action="open-share-modal">摘句分析图</button>
        <button class="selection-menu-item" type="button" data-action="open-note-modal">写笔记</button>
      </div>

      ${renderAIModal()}
      ${renderArticleAIModal()}
      ${renderNoteModal()}
      ${renderShareModal()}
    `;
  }

  function renderAIModal() {
    return `
      <div class="modal-shell article-modal" id="ai-modal" hidden>
        <div class="modal-backdrop" data-action="close-modal" data-target="ai-modal"></div>
        <div class="modal-panel article-dialog-panel">
          <div class="section-head section-head-split">
            <div>
              <h2>AI 对话</h2>
              <p>当前不会放在侧栏。先右键选句，再进这个对话窗继续问。</p>
            </div>
            <button class="secondary-button" type="button" data-action="close-modal" data-target="ai-modal">关闭</button>
          </div>
          <div class="selection-quote-card" id="ai-selection-preview">先在正文里选中一句话。</div>
          <div class="prompt-shortcuts article-shortcuts">
            <button class="secondary-button" type="button" data-action="selection-mode" data-mode="summarize">总结</button>
            <button class="secondary-button" type="button" data-action="selection-mode" data-mode="challenge">质疑</button>
            <button class="secondary-button" type="button" data-action="selection-mode" data-mode="extend">追问</button>
            <button class="secondary-button" type="button" data-action="selection-mode" data-mode="action">行动</button>
          </div>
          <form class="ai-thread-form" id="ai-thread-form">
            <label class="input-group">
              <span class="field-label">对话输入</span>
              <textarea id="ai-thread-input" rows="5" placeholder="基于选中的句子继续问，或者直接让 AI 解释这句话"></textarea>
            </label>
            <div class="clip-actions">
              <button class="primary-button" type="submit">发送到 AI</button>
            </div>
          </form>
          <div class="thread-list" id="thread-list"></div>
        </div>
      </div>
    `;
  }

  function renderArticleAIModal() {
    return `
      <div class="modal-shell article-modal" id="article-ai-modal" hidden>
        <div class="modal-backdrop" data-action="close-modal" data-target="article-ai-modal"></div>
        <div class="modal-panel article-dialog-panel article-ai-chat-panel">
          <div class="section-head section-head-split">
            <div>
              <h2>问 AI</h2>
              <p>这是针对全文的问答。你只需要输入问题，系统会自动把整篇文章一起发给模型。</p>
            </div>
            <button class="secondary-button" type="button" data-action="close-modal" data-target="article-ai-modal">关闭</button>
          </div>
          <div class="thread-list article-ai-thread-list" id="article-ai-thread-list"></div>
          <form class="ai-thread-form" id="article-ai-form">
            <label class="input-group">
              <span class="field-label">你的问题</span>
              <textarea id="article-ai-input" rows="5" placeholder="例如：这篇文章最值得我警惕的信号是什么？"></textarea>
            </label>
            <div class="clip-actions">
              <button class="primary-button" type="submit">发送到 AI</button>
            </div>
          </form>
        </div>
      </div>
    `;
  }

  function renderNoteModal() {
    return `
      <div class="modal-shell article-modal" id="note-modal" hidden>
        <div class="modal-backdrop" data-action="close-modal" data-target="note-modal"></div>
        <div class="modal-panel article-dialog-panel">
          <div class="section-head section-head-split">
            <div>
              <h2>写笔记</h2>
              <p>这里只保存你对选中句子的批注，不再整篇复制正文。</p>
            </div>
            <button class="secondary-button" type="button" data-action="close-modal" data-target="note-modal">关闭</button>
          </div>
          <div class="selection-quote-card" id="note-selection-preview">先在正文里选中一句话。</div>
          <form class="article-note-form" id="selection-note-form">
            <label class="input-group">
              <span class="field-label">你的批注</span>
              <textarea id="selection-note-body" rows="6" placeholder="写下你对这句话的判断、补充、疑问或自己的想法"></textarea>
            </label>
            <label class="input-group">
              <span class="field-label">标签</span>
              <input id="selection-note-tags" type="text" placeholder="判断, 观点, 方法论" />
            </label>
            <div class="clip-actions">
              <button class="primary-button" type="submit">保存批注</button>
            </div>
          </form>
        </div>
      </div>
    `;
  }

  function renderShareModal() {
    return `
      <div class="modal-shell article-modal" id="share-modal" hidden>
        <div class="modal-backdrop" data-action="close-modal" data-target="share-modal"></div>
        <div class="modal-panel article-dialog-panel article-share-panel">
          <div class="section-head section-head-split">
            <div>
              <h2>摘句分析图</h2>
              <p>突出你选中的句子，弱化上下文，用来分享更干净。</p>
            </div>
            <button class="secondary-button" type="button" data-action="close-modal" data-target="share-modal">关闭</button>
          </div>
          <div class="share-banner" id="share-status">先在正文里选中一句话。</div>
          <div class="share-card-preview" id="share-card-preview"></div>
          <div class="clip-actions">
            <button class="primary-button" type="button" data-action="download-share-card">下载图片</button>
          </div>
        </div>
      </div>
    `;
  }

  function renderAnnotatedBlocks(articleText) {
    // 先将字面量 \n\n 转为真正换行，再按双换行分割成段落
    const normalized = String(articleText || "").replace(/\\n\\n/g, "\n\n");
    return core
      .splitArticleBlocks(normalized)
      .map((block) => {
        // 替换段落内单个换行为空格，避免段内换行
        const cleanText = block.text.replace(/\n/g, " ");
        return `<p class="${block.heading ? "section" : ""}">${annotateBlockText(cleanText)}</p>`;
      })
      .join("");
  }

  function annotateBlockText(text) {
    const notes = notesForArticle()
      .filter((note) => note.excerpt)
      .sort((left, right) => String(right.excerpt).length - String(left.excerpt).length);

    if (!notes.length) return escapeHtml(text);

    let remainder = String(text || "");
    let html = "";

    while (remainder) {
      let bestMatch = null;

      for (const note of notes) {
        const excerpt = String(note.excerpt || "");
        if (!excerpt) continue;
        const index = remainder.indexOf(excerpt);
        if (index < 0) continue;
        if (!bestMatch || index < bestMatch.index || (index === bestMatch.index && excerpt.length > bestMatch.excerpt.length)) {
          bestMatch = { note, index, excerpt };
        }
      }

      if (!bestMatch) {
        html += escapeHtml(remainder);
        break;
      }

      html += escapeHtml(remainder.slice(0, bestMatch.index));
      html += `<span class="annotated-note" data-note-id="${escapeAttr(bestMatch.note.id)}" title="${escapeAttr(bestMatch.note.body || "查看批注")}">${escapeHtml(bestMatch.excerpt)}</span>`;
      remainder = remainder.slice(bestMatch.index + bestMatch.excerpt.length);
    }

    return html;
  }

  function notesForArticle() {
    return (state.profile.notes || [])
      .filter((note) => String(note.articleId || "") === String(id))
      .sort((left, right) => String(right.updatedAt || right.createdAt || "").localeCompare(String(left.updatedAt || left.createdAt || "")));
  }

  function bindStaticActions() {
    document.querySelector("[data-action='toggle-favorite']")?.addEventListener("click", () => {
      state.profile.favorites = core.toggleArticleState(state.profile.favorites, item);
      persist();
      toast(core.isFavorite(item, state.profile) ? "已收藏" : "已取消收藏");
    });

    document.querySelector("[data-action='toggle-later']")?.addEventListener("click", () => {
      state.profile.later = core.toggleArticleState(state.profile.later, item);
      persist();
      toast(core.isLater(item, state.profile) ? "已加入稍后读" : "已移出稍后读");
    });

    document.querySelector("[data-action='copy-link']")?.addEventListener("click", () => {
      copyText(core.getPublicSourceUrl(item));
    });

    document.addEventListener("click", (event) => {
      const actionNode = event.target.closest("[data-action]");
      const menu = document.getElementById("selection-menu");
      if (!actionNode && menu && !menu.hidden && !menu.contains(event.target)) {
        hideSelectionMenu();
      }
      if (!actionNode) return;

      const action = actionNode.getAttribute("data-action");
      if (!action) return;

      if (action === "copy-selection") {
        hideSelectionMenu();
        copyText(state.selection);
        return;
      }

      if (action === "open-ai-modal") {
        hideSelectionMenu();
        openAIModal();
        return;
      }

      if (action === "open-article-ai-modal") {
        openArticleAIModal();
        return;
      }

      if (action === "open-note-modal") {
        hideSelectionMenu();
        openNoteModal(state.selection);
        return;
      }

      if (action === "open-share-modal") {
        hideSelectionMenu();
        openShareModal();
        return;
      }

      if (action === "close-modal") {
        hideModal(actionNode.getAttribute("data-target"));
        return;
      }

      if (action === "selection-mode") {
        const mode = actionNode.getAttribute("data-mode") || "summarize";
        const selection = state.selection || item.summary;
        if (!selection) {
          toast("先在正文里选中一句话");
          return;
        }
        document.getElementById("ai-thread-input").value = core.selectionPrompt(item, selection, mode);
        openAIModal();
        return;
      }

      if (action === "download-share-card") {
        if (!state.selection) {
          toast("先在正文里选中一句话");
          return;
        }
        downloadShareCard()
          .then(() => toast("分享图已下载"))
          .catch((error) => toast(`分享图生成失败：${error.message || error}`));
      }
    });
  }

  function hydrateAIThread() {
    const form = document.getElementById("ai-thread-form");
    const input = document.getElementById("ai-thread-input");
    if (!form || !input) return;

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (state.aiPending) return;
      const prompt = String(input.value || "").trim();
      if (!prompt) {
        toast("请输入要问的问题");
        return;
      }

      core.pushThreadMessage(state.profile, state.threadId, { role: "user", content: prompt });
      persist(false);
      renderThread();
      input.value = "";

      const endpoint = resolveArticleAiEndpoint();
      if (endpoint) {
        try {
          state.aiPending = true;
          state.aiDraftMessage = { role: "assistant", content: "", pending: true };
          renderThread();
          setThreadPending(form, input, true);
          const reply = await callAIEndpoint(endpoint, { prompt, mode: "selection", selection: state.selection });
          const finalReply = reply || "接口没有返回内容。";
          await animateThreadReply("selection", finalReply);
          core.pushThreadMessage(state.profile, state.threadId, { role: "assistant", content: finalReply });
          persist();
          state.aiDraftMessage = null;
          renderThread();
          toast("已收到 AI 回复");
          return;
        } catch (error) {
          const message = `接口请求失败：${error.message || error}`;
          state.aiDraftMessage = null;
          core.pushThreadMessage(state.profile, state.threadId, { role: "assistant", content: message });
          persist();
          renderThread();
          toast(message);
          return;
        } finally {
          state.aiPending = false;
          setThreadPending(form, input, false);
        }
      }

      core.pushThreadMessage(state.profile, state.threadId, {
        role: "assistant",
        content: "当前还没有配置 AI 接口。你已经把问题保存到会话里，接入接口后就能直接发送。",
      });
      persist();
      renderThread();
      toast("已保存为本地 AI 草稿");
    });
  }

  function hydrateArticleAIThread() {
    const form = document.getElementById("article-ai-form");
    const input = document.getElementById("article-ai-input");
    if (!form || !input) return;

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (state.articleAiPending) return;
      const prompt = String(input.value || "").trim();
      if (!prompt) {
        toast("请输入要问的问题");
        return;
      }

      core.pushThreadMessage(state.profile, state.articleThreadId, { role: "user", content: prompt });
      persist(false);
      renderArticleAIThread();
      input.value = "";

      const endpoint = resolveArticleAiEndpoint();
      if (endpoint) {
        try {
          state.articleAiPending = true;
          state.articleAiDraftMessage = { role: "assistant", content: "", pending: true };
          renderArticleAIThread();
          setThreadPending(form, input, true);
          const reply = await callAIEndpoint(endpoint, { prompt, mode: "full" });
          const finalReply = reply || "接口没有返回内容。";
          await animateThreadReply("article", finalReply);
          core.pushThreadMessage(state.profile, state.articleThreadId, { role: "assistant", content: finalReply });
          persist();
          state.articleAiDraftMessage = null;
          renderArticleAIThread();
          toast("已收到 AI 回复");
          return;
        } catch (error) {
          const message = `接口请求失败：${error.message || error}`;
          state.articleAiDraftMessage = null;
          core.pushThreadMessage(state.profile, state.articleThreadId, { role: "assistant", content: message });
          persist();
          renderArticleAIThread();
          toast(message);
          return;
        } finally {
          state.articleAiPending = false;
          setThreadPending(form, input, false);
        }
      }

      core.pushThreadMessage(state.profile, state.articleThreadId, {
        role: "assistant",
        content: "当前还没有配置 AI 接口。你已经把问题保存到会话里，接入接口后就能直接发送。",
      });
      persist();
      renderArticleAIThread();
      toast("已保存为本地 AI 草稿");
    });
  }

  function hydrateNoteDialog() {
    const form = document.getElementById("selection-note-form");
    const bodyInput = document.getElementById("selection-note-body");
    const tagsInput = document.getElementById("selection-note-tags");
    if (!form || !bodyInput || !tagsInput) return;

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const selection = state.selection;
      if (!selection) {
        toast("先在正文里选中一句话");
        return;
      }

      const existing = state.activeNoteId
        ? state.profile.notes.find((note) => String(note.id) === String(state.activeNoteId))
        : findNoteBySelection(selection);

      const note = core.buildSelectionNote(item, selection, bodyInput.value, {
        id: existing?.id,
        tags: tagsInput.value,
        createdAt: existing?.createdAt,
      });

      core.upsertNote(state.profile, note);
      state.activeNoteId = note.id;
      persist();
      renderArticleProse();
      hideModal("note-modal");
      toast("句子批注已保存");
    });
  }

  function renderThread() {
    const list = document.getElementById("thread-list");
    const preview = document.getElementById("ai-selection-preview");
    if (preview) {
      preview.textContent = state.selection || "先在正文里选中一句话。";
    }
    if (!list) return;

    const thread = appendDraftMessage(state.profile.promptThreads[state.threadId] || [], state.aiDraftMessage);
    list.innerHTML = thread.length
      ? thread
          .map(
            (message) => `
              <div class="thread-message ${message.role} ${message.pending ? "is-pending" : ""}">
                <div class="thread-role">${escapeHtml(message.role === "assistant" ? "AI" : "你")}</div>
                <div class="thread-content">${escapeHtml(message.content)}</div>
              </div>
            `,
          )
          .join("")
      : '<div class="empty-state small">对话还没有内容。先右键选句，再发起一个问题。</div>';
  }

  function renderArticleAIThread() {
    const list = document.getElementById("article-ai-thread-list");
    if (!list) return;
    const thread = appendDraftMessage(state.profile.promptThreads[state.articleThreadId] || [], state.articleAiDraftMessage);
    list.innerHTML = thread.length
      ? thread
          .map(
            (message) => `
              <div class="thread-message ${message.role} ${message.pending ? "is-pending" : ""}">
                <div class="thread-role">${escapeHtml(message.role === "assistant" ? "AI" : "你")}</div>
                <div class="thread-content">${escapeHtml(message.content)}</div>
              </div>
            `,
          )
          .join("")
      : '<div class="empty-state small">这组问答会自动带上全文，你只需要输入问题。</div>';
  }

  function renderSharePreview() {
    const preview = document.getElementById("share-card-preview");
    const status = document.getElementById("share-status");
    if (!preview || !status) return;

    if (!state.selection) {
      status.textContent = "先在正文里选中一句话。";
      preview.innerHTML = '<div class="empty-state small">当前没有可预览的摘句。</div>';
      return;
    }

    const context = core.selectionContext(item.article, state.selection);
    const model = buildShareCardModel(item, state.selection, context);
    status.textContent = "当前会突出选中句子，并按固定 3:4 版式导出。";
    preview.innerHTML = buildShareCardSvg(model);
  }

  function updateSelectionPanels() {
    const notePreview = document.getElementById("note-selection-preview");
    if (notePreview) {
      notePreview.textContent = state.selection || "先在正文里选中一句话。";
    }
    renderThread();
    renderSharePreview();
  }

  function openAIModal() {
    if (!state.selection) {
      toast("先在正文里选中一句话");
      return;
    }
    updateSelectionPanels();
    showModal("ai-modal");
    document.getElementById("ai-thread-input")?.focus();
  }

  function openArticleAIModal() {
    renderArticleAIThread();
    showModal("article-ai-modal");
    document.getElementById("article-ai-input")?.focus();
  }

  function openNoteModal(selection, noteId = "") {
    const resolvedSelection = String(selection || state.selection || "").trim();
    const note = noteId
      ? state.profile.notes.find((entry) => String(entry.id) === String(noteId))
      : findNoteBySelection(resolvedSelection);

    if (note) {
      state.selection = String(note.excerpt || resolvedSelection || "").trim();
      state.activeNoteId = note.id;
    } else {
      state.selection = resolvedSelection;
      state.activeNoteId = "";
    }

    if (!state.selection) {
      toast("先在正文里选中一句话");
      return;
    }

    document.getElementById("note-selection-preview").textContent = state.selection;
    document.getElementById("selection-note-body").value = note?.body || "";
    document.getElementById("selection-note-tags").value = Array.isArray(note?.tags) ? note.tags.join(", ") : "";
    showModal("note-modal");
    document.getElementById("selection-note-body")?.focus();
  }

  function openShareModal() {
    if (!state.selection) {
      toast("先在正文里选中一句话");
      return;
    }
    renderSharePreview();
    showModal("share-modal");
  }

  function showModal(idValue) {
    const modal = document.getElementById(String(idValue || ""));
    if (!modal) return;
    modal.hidden = false;
  }

  function hideModal(idValue) {
    const modal = document.getElementById(String(idValue || ""));
    if (!modal) return;
    modal.hidden = true;
  }

  function initSelectionFX() {
    const prose = document.getElementById("article-prose");
    const menu = document.getElementById("selection-menu");
    if (!prose || !menu) return;

    document.addEventListener("selectionchange", () => {
      const selection = getSelectionText();
      if (selection) {
        state.selection = selection;
        updateSelectionPanels();
      }
    });

    prose.addEventListener("contextmenu", (event) => {
      const selection = getSelectionText();
      if (!selection) {
        hideSelectionMenu();
        return;
      }
      state.selection = selection;
      updateSelectionPanels();
      event.preventDefault();
      const { clientX, clientY } = event;
      menu.hidden = false;
      const menuRect = menu.getBoundingClientRect();
      const left = Math.min(clientX, window.innerWidth - menuRect.width - 12);
      const top = Math.min(clientY, window.innerHeight - menuRect.height - 12);
      menu.style.left = `${Math.max(12, left)}px`;
      menu.style.top = `${Math.max(12, top)}px`;
    });

    prose.addEventListener("click", (event) => {
      const noteAnchor = event.target.closest(".annotated-note");
      if (!noteAnchor) return;
      const noteId = noteAnchor.getAttribute("data-note-id") || "";
      openNoteModal(noteAnchor.textContent || "", noteId);
    });

    document.addEventListener("click", (event) => {
      if (menu.hidden) return;
      if (!menu.contains(event.target)) {
        hideSelectionMenu();
      }
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        hideSelectionMenu();
        hideModal("ai-modal");
        hideModal("article-ai-modal");
        hideModal("note-modal");
        hideModal("share-modal");
      }
    });

    window.addEventListener("scroll", hideSelectionMenu, { passive: true });
  }

  function hideSelectionMenu() {
    const menu = document.getElementById("selection-menu");
    if (!menu) return;
    menu.hidden = true;
  }

  function findNoteBySelection(selection) {
    const excerpt = String(selection || "").trim();
    return state.profile.notes.find((note) => String(note.articleId || "") === String(id) && String(note.excerpt || "").trim() === excerpt);
  }

  function renderArticleProse() {
    const prose = document.getElementById("article-prose");
    if (!prose) return;
    prose.innerHTML = renderAnnotatedBlocks(item.article);
  }

  function articleSourceUrl() {
    if (item.sourceUrl) return item.sourceUrl;
    if (isNoteArticle) return "";
    return core.getPublicSourceUrl(item);
  }

  async function downloadShareCard() {
    const context = core.selectionContext(item.article, state.selection);
    const svg = buildShareCardSvg(buildShareCardModel(item, state.selection, context));
    const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    try {
      const image = await loadImage(url);
      const canvas = document.createElement("canvas");
      canvas.width = 1080;
      canvas.height = 1440;
      const context2d = canvas.getContext("2d");
      context2d.drawImage(image, 0, 0, canvas.width, canvas.height);
      const pngBlob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
      if (!pngBlob) {
        throw new Error("无法导出 PNG");
      }
      const link = document.createElement("a");
      link.href = URL.createObjectURL(pngBlob);
      link.download = `${slugify(item.title || "share-card")}.png`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(link.href), 1200);
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  function getSelectionText() {
    const selection = window.getSelection();
    const text = String(selection?.toString() || "").trim();
    if (!text) return "";
    const prose = document.getElementById("article-prose");
    if (prose && !prose.contains(selection?.anchorNode)) return "";
    return text;
  }

  function callAIEndpoint(endpoint, options = {}) {
    const prompt = String(options.prompt || "").trim();
    return fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        article: {
          id,
          title: item.title,
          summary: item.summary,
          article: item.article,
          sourceName: item.sourceName,
          sourceUrl: item.sourceUrl,
          tag: item.tag,
          deck: item.deck,
          takeaways: Array.isArray(item.takeaways) ? item.takeaways : [],
          aiSummary: item.aiSummary || "",
        },
        prompt,
        mode: String(options.mode || "selection"),
        selection: String(options.selection || state.selection || "").trim(),
      }),
    }).then(async (response) => {
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || data.message || `HTTP ${response.status}`);
      }
      return data.reply || data.content || data.message || "";
    });
  }

  function appendDraftMessage(thread, draft) {
    const base = Array.isArray(thread) ? [...thread] : [];
    if (draft?.content || draft?.pending) {
      base.push(draft);
    }
    return base;
  }

  async function animateThreadReply(kind, text) {
    const content = String(text || "");
    const chunks = content.length > 900 ? 28 : content.length > 420 ? 18 : 10;
    const targetKey = kind === "article" ? "articleAiDraftMessage" : "aiDraftMessage";
    for (let index = 1; index <= content.length; index += chunks) {
      state[targetKey] = {
        role: "assistant",
        content: content.slice(0, Math.min(index, content.length)),
        pending: index < content.length,
      };
      if (kind === "article") {
        renderArticleAIThread();
      } else {
        renderThread();
      }
      await wait(index < content.length ? 18 : 0);
    }
  }

  function setThreadPending(form, input, pending) {
    const button = form?.querySelector('button[type="submit"]');
    if (input) input.disabled = pending;
    if (button) {
      button.disabled = pending;
      button.textContent = pending ? "AI 思考中..." : "发送到 AI";
    }
  }

  function wait(ms) {
    return new Promise((resolve) => window.setTimeout(resolve, ms));
  }

  function resolveArticleAiEndpoint() {
    const preferred = String(state.profile.preferences.chatEndpoint || "").trim();
    if (preferred) {
      return preferred;
    }
    return defaultArticleAiEndpoint(state.cloudSession);
  }

  function defaultArticleAiEndpoint(session = null) {
    return `${core.resolveApiBase(session?.apiBase || "")}/api/article-ai`;
  }

  function persist(save = true) {
    state.profile = core.normalizeSyncedProfile(state.profile, state.email);
    core.canonicalizeProfileState(state.profile, payload.items);
    core.saveState({ email: state.email, profile: state.profile });
    void pushCloudProfileSilently();
  }

  async function pushCloudProfileSilently() {
    if (!state.cloudSession?.token || !state.email) return;
    try {
      const outgoingProfile = core.normalizeSyncedProfile(state.profile, state.email);
      core.canonicalizeProfileState(outgoingProfile, payload.items);
      const result = await core.pushCloudProfile(state.cloudSession, outgoingProfile);
      if (result?.profile) {
        state.profile = core.normalizeSyncedProfile(result.profile, state.email, state.profile.name);
        core.canonicalizeProfileState(state.profile, payload.items);
        core.saveProfile(state.email, state.profile);
      }
    } catch {
      return;
    }
  }

  async function bootstrapCloudSession() {
    if (!state.cloudSession?.token) return;
    try {
      const result = await core.fetchCloudProfile(state.cloudSession);
      const nextEmail = core.normalizeEmail(state.cloudSession.email || state.email);
      const localProfile = core.normalizeSyncedProfile(core.loadProfile(nextEmail), nextEmail, state.profile.name);
      core.canonicalizeProfileState(localProfile, payload.items);
      const remoteProfile = core.normalizeSyncedProfile(result?.profile || {}, nextEmail, result?.name || localProfile.name);
      core.canonicalizeProfileState(remoteProfile, payload.items);
      state.email = nextEmail;
      if (core.isEmptyProfile(remoteProfile) && !core.isEmptyProfile(localProfile)) {
        state.profile = localProfile;
        core.saveState({ email: state.email, profile: state.profile });
        await pushCloudProfileSilently();
      } else {
        state.profile = remoteProfile;
        core.saveState({ email: state.email, profile: state.profile });
      }
      renderArticleProse();
    } catch {
      return;
    }
  }

  function markRead() {
    state.profile.read = core.addArticleState(state.profile.read, item);
    persist();
  }

  function resolveArticleId() {
    const params = new URLSearchParams(window.location.search);
    const queryId = params.get("id");
    if (queryId) return queryId;
    const segments = window.location.pathname.split("/").filter(Boolean);
    const last = segments[segments.length - 1];
    if (last && last !== "index.html" && last !== "article.html") return decodeURIComponent(last);
    return "";
  }

  function resolveRequestedRecord(profile) {
    const params = new URLSearchParams(window.location.search);
    const queryId = String(params.get("id") || "").trim();
    const directNoteId = String(params.get("note") || "").trim();
    const noteId = directNoteId || (queryId.startsWith("note:") ? queryId.slice(5) : "");

    if (noteId) {
      const clipNote = (profile.notes || []).find((entry) => String(entry.id || "") === noteId);
      if (clipNote) {
        return {
          articleId: `note:${noteId}`,
          note: clipNote,
          item: buildArticleItemFromNote(clipNote),
        };
      }
    }

    const articleId = resolveArticleId();
    return {
      articleId,
      note: null,
      item: payload.items.find((entry) => String(entry.id) === String(articleId)),
    };
  }

  function buildArticleItemFromNote(noteEntry) {
    const safeNote = noteEntry && typeof noteEntry === "object" ? noteEntry : {};
    const title = String(safeNote.articleTitle || safeNote.title || "未命名剪藏").trim() || "未命名剪藏";
    const articleBody = buildNoteArticleBody(safeNote);
    const summary = buildNoteSummary(safeNote, articleBody);
    return {
      id: `note:${String(safeNote.id || Date.now())}`,
      title,
      summary,
      article: articleBody,
      aiSummary: String(safeNote.aiSummary || "").trim(),
      sourceName: String(safeNote.sourceName || (safeNote.kind === "clip" ? "网页剪藏" : "知识库")).trim() || "知识库",
      sourceUrl: String(safeNote.sourceUrl || "").trim(),
      publishedAt: formatNoteDate(safeNote.updatedAt || safeNote.createdAt),
      takeaways: [],
      tag: safeNote.kind === "clip" ? "网页剪藏" : safeNote.kind === "selection-note" ? "句子批注" : "手写笔记",
      deck: safeNote.kind === "clip" ? "知识库" : "笔记",
      kind: "knowledge",
      feedKey: "knowledge",
      contentType: "knowledge-note",
      status: "live",
    };
  }

  function buildNoteArticleBody(noteEntry) {
    const body = String(noteEntry?.body || "").trim();
    if (noteEntry?.kind === "selection-note") {
      return [
        noteEntry.excerpt ? `摘句\n${String(noteEntry.excerpt).trim()}` : "",
        body ? `批注正文\n${body}` : "",
        noteEntry.contextBefore || noteEntry.contextAfter
          ? `上下文\n${[String(noteEntry.contextBefore || "").trim(), String(noteEntry.excerpt || "").trim(), String(noteEntry.contextAfter || "").trim()].filter(Boolean).join("")}`
          : "",
      ]
        .filter(Boolean)
        .join("\n\n");
    }
    return body || "这条知识条目还没有正文。";
  }

  function buildNoteSummary(noteEntry, articleBody) {
    const excerpt = String(noteEntry?.excerpt || "").trim();
    if (excerpt) return excerpt;
    const firstBlock = String(articleBody || "")
      .split(/\n{2,}/)
      .map((block) => block.trim())
      .find(Boolean) || "";
    const compact = firstBlock.replace(/\s+/g, " ").trim();
    if (!compact) return "这是一条保存到知识库的条目。";
    return compact.length > 88 ? `${compact.slice(0, 88).trimEnd()}…` : compact;
  }

  function formatNoteDate(value) {
    const safe = String(value || "").trim();
    const match = safe.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!match) return safe || "未标注时间";
    return `${match[1]}-${match[2]}-${match[3]}`;
  }

  function toast(message) {
    if (!toastRoot) return;
    const node = document.createElement("div");
    node.className = "toast";
    node.textContent = message;
    toastRoot.appendChild(node);
    window.setTimeout(() => node.classList.add("is-visible"), 10);
    window.setTimeout(() => {
      node.classList.remove("is-visible");
      window.setTimeout(() => node.remove(), 220);
    }, 2200);
  }

  function copyText(value) {
    const text = String(value || "");
    if (!text) {
      toast("没有可复制的内容");
      return;
    }
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).then(() => toast("已复制到剪贴板")).catch(() => fallbackCopy(text));
      return;
    }
    fallbackCopy(text);
  }

  function fallbackCopy(text) {
    const input = document.createElement("textarea");
    input.value = text;
    input.style.position = "fixed";
    input.style.opacity = "0";
    document.body.appendChild(input);
    input.focus();
    input.select();
    document.execCommand("copy");
    input.remove();
    toast("已复制到剪贴板");
  }

  function initCursorFX() {
    if (!cursor || !window.matchMedia("(pointer:fine)").matches) {
      cursor?.remove();
      return;
    }

    let currentX = window.innerWidth / 2;
    let currentY = window.innerHeight / 2;
    let targetX = currentX;
    let targetY = currentY;

    const tick = () => {
      currentX += (targetX - currentX) * 0.16;
      currentY += (targetY - currentY) * 0.16;
      cursor.style.transform = `translate3d(${currentX}px, ${currentY}px, 0)`;
      window.requestAnimationFrame(tick);
    };

    document.addEventListener("pointermove", (event) => {
      targetX = event.clientX;
      targetY = event.clientY;
      cursor.classList.add("is-visible");
    });

    document.addEventListener("pointerdown", () => {
      cursor.classList.add("is-pressed");
      window.clearTimeout(cursor.releaseTimer);
      cursor.releaseTimer = window.setTimeout(() => cursor.classList.remove("is-pressed"), 140);
    });

    document.addEventListener("pointerleave", () => cursor.classList.remove("is-visible"));
    window.requestAnimationFrame(tick);
  }

  function initHeroTitleFit() {
    const schedule = () => {
      window.cancelAnimationFrame(initHeroTitleFit.rafId);
      initHeroTitleFit.rafId = window.requestAnimationFrame(fitHeroTitleToSingleLine);
    };

    schedule();
    window.addEventListener("resize", schedule, { passive: true });
    window.addEventListener("orientationchange", schedule, { passive: true });
    const fontsReady = document.fonts?.ready;
    if (fontsReady && typeof fontsReady.then === "function") {
      fontsReady.then(schedule).catch(() => {});
    }
  }

  function fitHeroTitleToSingleLine() {
    const title = document.querySelector(".article-topbar h1");
    if (!title) return;

    const shouldFitSingleLine = window.innerWidth > 860;
    title.classList.toggle("is-fluid-single-line", shouldFitSingleLine);
    title.style.removeProperty("font-size");

    if (!shouldFitSingleLine) return;

    const maxSize = window.innerWidth >= 1680 ? 58 : window.innerWidth >= 1440 ? 54 : 50;
    const minSize = window.innerWidth >= 1200 ? 32 : 28;

    let low = minSize;
    let high = maxSize;
    let best = minSize;

    for (let index = 0; index < 14; index += 1) {
      const mid = (low + high) / 2;
      title.style.fontSize = `${mid}px`;
      if (title.scrollWidth <= title.clientWidth + 1) {
        best = mid;
        low = mid + 0.35;
      } else {
        high = mid - 0.35;
      }
    }

    title.style.fontSize = `${Math.max(minSize, Math.min(best, maxSize)).toFixed(2)}px`;
  }

  function escapeHtml(value) {
    return core.escapeHtml(value);
  }

  function escapeAttr(value) {
    return core.escapeAttr(value);
  }

  function buildShareCardModel(article, selection, context) {
    const topText = String(context?.before || article?.summary || "").trim();
    const focusText = String(context?.focus || selection || "").trim();
    const bottomText = String(context?.after || article?.heatReason || article?.sourceName || "").trim();

    return {
      top: fitShareTextBlock(topText, "context"),
      focus: fitShareTextBlock(focusText, "focus"),
      bottom: fitShareTextBlock(bottomText, "context"),
      footer: fitShareTextBlock(`${article?.title || "未标注文章"} · ${article?.sourceName || "未标注来源"}`, "footer"),
    };
  }

  function fitShareTextBlock(text, kind) {
    const source = normalizeShareText(text);
    const profiles = shareTextProfiles(kind);
    const fallback = profiles[profiles.length - 1];

    if (!source) {
      return {
        ...fallback,
        lines: [""],
      };
    }

    for (const profile of profiles) {
      const wrapped = wrapTextByUnits(source, profile.maxUnits);
      if (wrapped.length <= profile.maxLines) {
        return {
          ...profile,
          lines: wrapped,
        };
      }
    }

    const clamped = clampTextLines(source, fallback.maxUnits, fallback.maxLines);
    return {
      ...fallback,
      lines: clamped,
    };
  }

  function shareTextProfiles(kind) {
    if (kind === "focus") {
      return [
        { fontSize: 66, lineHeight: 88, maxUnits: 12.2, maxLines: 5 },
        { fontSize: 60, lineHeight: 82, maxUnits: 13.2, maxLines: 5 },
        { fontSize: 54, lineHeight: 76, maxUnits: 14.4, maxLines: 5 },
        { fontSize: 48, lineHeight: 68, maxUnits: 15.8, maxLines: 5 },
        { fontSize: 43, lineHeight: 62, maxUnits: 17.2, maxLines: 5 },
      ];
    }

    if (kind === "footer") {
      return [
        { fontSize: 24, lineHeight: 32, maxUnits: 38, maxLines: 1 },
        { fontSize: 22, lineHeight: 30, maxUnits: 42, maxLines: 1 },
        { fontSize: 20, lineHeight: 28, maxUnits: 46, maxLines: 1 },
      ];
    }

    return [
      { fontSize: 22, lineHeight: 38, maxUnits: 27, maxLines: 3 },
      { fontSize: 20, lineHeight: 34, maxUnits: 30, maxLines: 3 },
      { fontSize: 18, lineHeight: 30, maxUnits: 33, maxLines: 3 },
    ];
  }

  function normalizeShareText(value) {
    return String(value || "")
      .replace(/\s+/g, " ")
      .replace(/[“”]/g, '"')
      .replace(/[‘’]/g, "'")
      .trim();
  }

  function measureShareUnits(char) {
    const symbol = String(char || "");
    if (!symbol) return 0;
    if (/\s/.test(symbol)) return 0.32;
    if (/[\u4e00-\u9fff]/.test(symbol)) return 1;
    if (/[A-Z]/.test(symbol)) return 0.74;
    if (/[a-z]/.test(symbol)) return 0.58;
    if (/[0-9]/.test(symbol)) return 0.56;
    return 0.44;
  }

  function wrapTextByUnits(text, maxUnits) {
    const source = normalizeShareText(text);
    if (!source) return [""];

    const lines = [];
    let current = "";
    let currentUnits = 0;

    for (const char of source) {
      if (char === "\n") {
        if (current.trim()) lines.push(current.trim());
        current = "";
        currentUnits = 0;
        continue;
      }

      const nextUnits = measureShareUnits(char);
      if (current && currentUnits + nextUnits > maxUnits) {
        lines.push(current.trim());
        current = char;
        currentUnits = nextUnits;
        continue;
      }

      current += char;
      currentUnits += nextUnits;
    }

    if (current.trim()) lines.push(current.trim());
    return lines.length ? lines : [""];
  }

  function truncateTextByUnits(text, maxUnits) {
    const source = normalizeShareText(text);
    if (!source) return "";

    const ellipsisUnits = measureShareUnits("…");
    let current = "";
    let currentUnits = 0;

    for (const char of source) {
      const nextUnits = measureShareUnits(char);
      if (current && currentUnits + nextUnits + ellipsisUnits > maxUnits) {
        return `${current.trimEnd()}…`;
      }
      current += char;
      currentUnits += nextUnits;
    }

    return current.trim();
  }

  function clampTextLines(text, maxUnits, maxLines) {
    const wrapped = wrapTextByUnits(text, maxUnits);
    if (wrapped.length <= maxLines) return wrapped;
    const visibleLines = wrapped.slice(0, Math.max(0, maxLines - 1));
    const remainder = wrapped.slice(Math.max(0, maxLines - 1)).join("");
    return [...visibleLines, truncateTextByUnits(remainder, maxUnits)];
  }

  function buildShareCardSvg(model) {
    return `
      <svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1440" viewBox="0 0 1080 1440" class="share-card-svg">
        <defs>
          <filter id="softBlur" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="3.4" />
          </filter>
        </defs>
        <rect width="1080" height="1440" fill="#f6f1e8" />
        <rect x="46" y="46" width="988" height="1348" rx="42" fill="#fcfaf6" stroke="#e7dccd" />
        ${renderSvgText(model.top, 154, 232, "#b0a698", 0.34, true)}
        ${renderSvgText(model.focus, 154, 492, "#1f1a17", 1, false, {
          fontFamily: "'Source Han Serif SC','Songti SC','STSong','Noto Serif SC',serif",
          fontWeight: 600,
          letterSpacing: "-0.02em",
        })}
        ${renderSvgText(model.bottom, 154, 1006, "#b0a698", 0.32, true)}
        <line x1="154" y1="1238" x2="926" y2="1238" stroke="#e7dccd" stroke-width="1.5" />
        <text x="154" y="1298" font-size="26" font-family="'PingFang SC','Hiragino Sans GB','Microsoft YaHei',sans-serif" fill="#202020">${BRAND_NAME}</text>
        ${renderSvgText(model.footer, 926, 1298, "#666159", 1, false, {
          fontFamily: "'PingFang SC','Hiragino Sans GB','Microsoft YaHei',sans-serif",
          textAnchor: "end",
        })}
      </svg>
    `.trim();
  }

  function renderSvgText(block, x, startY, color, opacity, blurred, options = {}) {
    const lines = Array.isArray(block?.lines) ? block.lines : [""];
    const fontSize = Number(block?.fontSize || options.fontSize || 20);
    const lineHeight = Number(block?.lineHeight || options.lineHeight || Math.round(fontSize * 1.6));
    const fontFamily = options.fontFamily || "'PingFang SC','Hiragino Sans GB','Microsoft YaHei',sans-serif";
    const fontWeight = options.fontWeight ? ` font-weight="${options.fontWeight}"` : "";
    const textAnchor = options.textAnchor ? ` text-anchor="${options.textAnchor}"` : "";
    const letterSpacing = options.letterSpacing ? ` letter-spacing="${options.letterSpacing}"` : "";

    return lines
      .map((line, index) => {
        const attrs = [
          `x="${x}"`,
          `y="${startY + index * lineHeight}"`,
          `font-size="${fontSize}"`,
          `font-family="${fontFamily}"`,
          `fill="${color}"`,
          `opacity="${opacity}"`,
        ];
        if (blurred) attrs.push('filter="url(#softBlur)"');
        return `<text ${attrs.join(" ")}${fontWeight}${textAnchor}${letterSpacing}>${xmlEscape(line)}</text>`;
      })
      .join("");
  }

  function loadImage(url) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("图片加载失败"));
      image.src = url;
    });
  }

  function slugify(value) {
    return (
      String(value || "")
        .toLowerCase()
        .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, "-")
        .replace(/^-+|-+$/g, "") || "share-card"
    );
  }

  function xmlEscape(value) {
    return String(value || "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&apos;");
  }
})();
