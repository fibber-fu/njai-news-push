(function bootstrapPortalApp() {
  const core = window.PortalCore;
  const BRAND_NAME = "Neural Junction";
  const root = document.getElementById("app-root");
  const cursor = document.getElementById("portal-cursor");
  const toastRoot = document.getElementById("toast-root");
  const searchParams = new URLSearchParams(window.location.search);
  const authRoute = searchParams.get("auth") === "1";
  const payload = core.normalizePayload(core.combinePayloads(window.INFO_PLATFORM_DATA || {}, window.AI_NEWS_DATA || {}));
  const pageMode = document.body?.dataset.page || "home";
  const CLIP_EXTRACT_BUTTON_LABEL = "提取链接正文 / 视频字幕";

  if (!root) return;

  if (authRoute) {
    document.body.dataset.page = "auth";
  }

  const bundle = core.loadState();
  const state = {
    email: bundle.email,
    profile: bundle.profile,
    cloudSession: core.loadCloudSession(),
    syncStatus: "local",
    composeIntent: pageMode === "section" && new URLSearchParams(window.location.search).get("compose") === "1",
    activeView: pageMode === "home" ? "all" : resolveInitialView(bundle.profile.preferences.activeView || "all"),
    query: bundle.profile.preferences.query || "",
    sort: bundle.profile.preferences.sort || "fresh",
    onlyUnread: Boolean(bundle.profile.preferences.onlyUnread),
    activeSource: "all",
    activeTag: "all",
    editingNoteId: "",
    pendingSelection: "",
    activeNoteViewId: "",
    authRoute,
    authReturnTo: resolveAuthReturnTo(),
  };
  let clipExtractionRunId = 0;

  state.profile = core.normalizeSyncedProfile(state.profile, state.email);
  core.canonicalizeProfileState(state.profile, payload.items);
  if (state.email) {
    core.saveState({ email: state.email, profile: state.profile });
  }

  root.innerHTML = renderShell(payload, state);
  hydrateIdentity(state);
  hydrateFilters();
  hydrateNotesForm();
  hydrateQuickActions();
  hydrateLoginModal();
  hydrateClipDraftRecovery();
  initCursorFX();
  renderAll();
  void bootstrapCloudSession();

  function renderShell(data, current) {
    const authMarkup = current.authRoute ? renderAuthPortal() : "";
    return `
      ${renderRuntimeOverrides()}
      ${current.authRoute ? authMarkup : `
        <div class="portal-shell">
          ${renderHeader()}
          <div class="portal-body ${pageMode === "home" ? "is-home" : "is-section"}">
            ${renderRail()}
            ${pageMode === "home" ? renderHomeMain(data) : renderSectionMain()}
          </div>
        </div>
      `}
    `;
  }

  function renderHeader() {
    return `
      <header class="portal-header">
        <div class="portal-header-inner">
          <a class="site-brand-link" href="./index.html">
            <div class="site-brand">
              <p class="brand-kicker">PERSONAL INTEL OS</p>
              <h1>${BRAND_NAME}</h1>
            </div>
          </a>
          <nav class="portal-top-links" aria-label="快捷切换">
            <a class="top-link" href="./section.html?view=ai">AI 资讯</a>
            <a class="top-link" href="./section.html?view=news">新闻</a>
            <a class="top-link" href="./section.html?view=highlights">摘录</a>
          </nav>
          <div class="site-actions">
            <button class="chip-button" id="profile-chip" data-action="open-auth">登录门户</button>
            <a class="chip-button" href="./section.html?view=knowledge&compose=1">写一条笔记</a>
          </div>
        </div>
      </header>
    `;
  }

  function renderRail() {
    return `
      <aside class="portal-rail">
        <div class="rail-mark">栏目</div>
        <div class="rail-tabs" id="view-tabs"></div>
      </aside>
    `;
  }

  function renderHomeMain(data) {
    return `
      <main class="portal-main portal-main-home">
        <section class="portal-stage portal-stage-home">
          <div class="section-head stage-head">
            <div>
              <h2>今日必读</h2>
              <p>先看今天最该读的 3 条，再决定进入 AI、新闻还是摘录工作区。</p>
            </div>
            <div class="section-head-metrics">
              <span class="metric-pill">${escapeHtml(core.formatDateTime(data.updatedAt))}</span>
              <span class="metric-pill">${escapeHtml(String(data.sources.length))} 个来源</span>
            </div>
          </div>
          <div class="daily-picks-grid" id="daily-picks-grid"></div>
        </section>
        <section class="home-workstrip" aria-label="继续工作">
          ${renderHomeWorkstrip()}
        </section>
      </main>
    `;
  }

  function renderSectionMain() {
    if (state.activeView === "knowledge") {
      return `
        <main class="portal-main portal-main-section">
          ${renderNotesSection()}
        </main>
      `;
    }

    return `
      <main class="portal-main portal-main-section">
        <section class="content-section section-page-head section-editorial-head">
          <div class="section-head section-head-split">
            <div>
              <h2 id="stream-title">信息流</h2>
              <p id="stream-copy">进入栏目页后只保留这个分区，按阅读密度浏览，不继续堆首页模块。</p>
            </div>
            <div class="section-head-metrics" id="stream-count"></div>
          </div>
          <div class="stream-toolbar">
            <input id="search-input" class="search-input" type="search" value="${escapeAttr(state.query)}" placeholder="搜索标题、来源、摘要" />
            <button class="toggle-chip ${state.onlyUnread ? "is-active" : ""}" id="only-unread" type="button">仅未读</button>
            <select id="sort-select" class="sort-select" aria-label="排序方式">
              <option value="fresh">最新优先</option>
              <option value="saved">收藏优先</option>
              <option value="source">来源优先</option>
            </select>
          </div>
        </section>

        <section class="content-section panel-stream">
          <div class="feed-list" id="feed-list" aria-live="polite"></div>
        </section>
      </main>
    `;
  }

  function renderNotesSection() {
    return `
      <section class="content-section notes-section" id="notes">
        <div class="section-head section-head-split">
          <div>
            <h2>笔记工作台</h2>
            <p>左边写和整理，右边回看你已经沉淀下来的句子批注和剪藏文章。</p>
          </div>
          <div class="section-head-metrics">${escapeHtml(String(state.profile.notes.length))} 条笔记</div>
        </div>
        <div class="notes-workspace">
          <div class="notes-composer-panel">
            <form class="clip-form" id="clip-form">
              <div class="clip-grid">
                <label class="input-group">
                  <span class="field-label">标题</span>
                  <input id="clip-title" type="text" placeholder="笔记标题 / 公号标题" />
                </label>
                <label class="input-group">
                  <span class="field-label">来源链接 / 分享文案</span>
                  <input id="clip-source" type="text" placeholder="公众号链接 / 抖音分享文案 / 文章链接" />
                </label>
              </div>
              <label class="input-group">
                <span class="field-label">正文 / 摘录</span>
                <textarea id="clip-content" rows="8" placeholder="把公众号内容、你自己的摘录、或者 AI 生成的整理直接贴进来"></textarea>
              </label>
              <div class="clip-grid">
                <label class="input-group">
                  <span class="field-label">标签</span>
                  <input id="clip-tags" type="text" placeholder="AI,产品,方法论" />
                </label>
                <label class="input-group">
                  <span class="field-label">来源名</span>
                  <input id="clip-source-name" type="text" placeholder="公众号 / 网站名称" />
                </label>
              </div>
              <label class="input-group">
                <span class="field-label">上传录音 / 视频</span>
                <input id="clip-media-file" type="file" accept="audio/*,video/*" />
              </label>
              <div class="clip-actions">
                <button class="primary-button" type="submit" id="clip-submit">保存剪藏</button>
                <button class="secondary-button" type="button" data-action="extract-url">提取链接正文 / 视频字幕</button>
                <button class="secondary-button" type="button" data-action="transcribe-media">上传转文字</button>
                <button class="secondary-button" type="button" data-action="generate-clip-ai">问 AI</button>
                <button class="secondary-button" type="button" data-action="reset-clip">清空表单</button>
                <button class="secondary-button" type="button" data-action="prefill-selection">用当前文章句子填充</button>
              </div>
              <div class="clip-progress" id="clip-progress" hidden>
                <div class="clip-progress-head">
                  <div>
                    <strong id="clip-progress-title">正在处理链接</strong>
                    <p id="clip-progress-copy">系统会按阶段显示当前进度。</p>
                  </div>
                  <span class="clip-progress-percent" id="clip-progress-percent">0%</span>
                </div>
                <div class="clip-progress-bar" aria-hidden="true">
                  <span class="clip-progress-fill" id="clip-progress-fill"></span>
                </div>
                <div class="clip-progress-steps" id="clip-progress-steps"></div>
              </div>
            </form>
          </div>
          <div class="notes-library-panel">
            <div class="notes-library-head">
              <div>
                <h3>已存笔记</h3>
                <p>句子批注会标明来自哪篇文章，普通剪藏则保留原链接和标签。</p>
              </div>
              <span class="metric-pill">${escapeHtml(String(state.profile.notes.length))} 条</span>
            </div>
            <div class="notes-list" id="notes-list"></div>
          </div>
        </div>
        ${renderNoteViewerModal()}
      </section>
    `;
  }

  function renderNoteViewerModal() {
    return `
      <div class="modal-shell note-view-modal" id="note-view-modal" hidden>
        <div class="modal-backdrop" data-action="close-note-view"></div>
        <div class="modal-panel note-view-panel">
          <div class="section-head section-head-split">
            <div>
              <h2 id="note-view-title">剪藏全文</h2>
              <p id="note-view-kicker">在站内回看你保存下来的剪藏和笔记全文。</p>
            </div>
            <button class="secondary-button" type="button" data-action="close-note-view">关闭</button>
          </div>
          <div class="note-view-meta" id="note-view-meta"></div>
          <div class="note-view-source" id="note-view-source"></div>
          <div class="note-view-body" id="note-view-body"></div>
        </div>
      </div>
    `;
  }

  function renderRuntimeOverrides() {
    return `
      <style id="portal-runtime-overrides">
        body[data-page="auth"] {
          overflow: hidden;
        }

        body[data-page="auth"] #app-root {
          min-height: 100svh;
        }

        .feed-card,
        .stream-row,
        .daily-lead-card,
        .daily-secondary-card,
        .headline-item,
        .note-card,
        .highlight-card {
          overflow: hidden;
        }

        .feed-card-inner,
        .stream-row-main,
        .headline-body,
        .note-head {
          min-width: 0;
        }

        .feed-summary,
        .stream-row-summary,
        .headline-summary,
        .daily-lead-summary,
        .daily-secondary-summary,
        .note-body,
        .feature-copy,
        .thread-content,
        .selection-quote-card,
        .share-card-context {
          display: -webkit-box;
          overflow: hidden;
          -webkit-box-orient: vertical;
        }

        .feed-summary,
        .stream-row-summary,
        .headline-summary {
          -webkit-line-clamp: 2;
        }

        .daily-lead-summary {
          -webkit-line-clamp: 5;
        }

        .note-body {
          -webkit-line-clamp: 3;
        }

        .selection-quote-card,
        .share-card-context {
          -webkit-line-clamp: 4;
        }

        .feed-card {
          max-height: 332px;
        }

        .stream-row {
          max-height: 258px;
        }

        .daily-lead-card {
          max-height: 520px;
        }

        .daily-secondary-card {
          max-height: 320px;
        }

        body[data-page="home"] .daily-secondary-summary {
          display: -webkit-box;
          white-space: normal;
          overflow: hidden;
          -webkit-line-clamp: 4;
          max-width: none;
          width: 100%;
        }

        .article-panel,
        .article-prose,
        .article-prose p,
        .article-panel p,
        .article-source-row {
          color: var(--text) !important;
        }

        .article-prose {
          font-family: var(--font-serif);
        }

        .article-prose p {
          margin-bottom: 1.1em;
        }

        .auth-portal-shell {
          min-height: 100svh;
          display: grid;
          place-items: center;
          padding: 24px;
          background:
            radial-gradient(circle at top left, rgba(44, 86, 115, 0.12), transparent 26%),
            radial-gradient(circle at 92% 8%, rgba(147, 98, 57, 0.10), transparent 24%),
            linear-gradient(180deg, #f8f4ec 0%, #f3ede3 100%);
        }

        .auth-portal-shell::before {
          content: "";
          position: fixed;
          inset: 0;
          pointer-events: none;
          background:
            linear-gradient(180deg, rgba(255, 255, 255, 0.42), transparent 28%),
            linear-gradient(90deg, rgba(94, 76, 54, 0.022) 1px, transparent 1px);
          background-size: auto, 28px 28px;
          mask-image: linear-gradient(180deg, rgba(0, 0, 0, 0.38), transparent 86%);
          opacity: 0.9;
        }

        .auth-portal-panel {
          position: relative;
          width: min(1120px, 100%);
          min-height: min(760px, calc(100svh - 48px));
          display: grid;
          grid-template-columns: minmax(280px, 0.9fr) minmax(400px, 1.1fr);
          overflow: hidden;
          border-radius: 36px;
          background: rgba(255, 253, 248, 0.95);
          box-shadow: 0 28px 80px rgba(53, 41, 28, 0.16);
        }

        .auth-portal-side {
          position: relative;
          display: grid;
          align-content: space-between;
          gap: 28px;
          padding: 44px;
          background:
            radial-gradient(circle at 86% 14%, rgba(44, 86, 115, 0.18), transparent 18%),
            radial-gradient(circle at 18% 86%, rgba(147, 98, 57, 0.12), transparent 20%),
            linear-gradient(180deg, #dfe9f6 0%, #eef3fb 52%, #f8f4ec 100%);
          border-right: 1px solid rgba(94, 76, 54, 0.12);
        }

        .auth-portal-side::before {
          content: "";
          position: absolute;
          inset: 28px;
          border-radius: 28px;
          border: 1px solid rgba(255, 255, 255, 0.5);
          pointer-events: none;
        }

        .auth-portal-side-top,
        .auth-portal-side-bottom {
          position: relative;
          z-index: 1;
        }

        .auth-portal-kicker {
          margin: 0 0 10px;
          color: var(--muted);
          font-size: 0.75rem;
          letter-spacing: 0.18em;
          text-transform: uppercase;
          font-weight: 600;
        }

        .auth-portal-side h2 {
          margin: 0;
          font-family: var(--font-display);
          font-size: clamp(2.8rem, 5vw, 4.4rem);
          line-height: 0.94;
          letter-spacing: -0.05em;
          color: var(--text);
        }

        .auth-portal-side-copy {
          margin: 14px 0 0;
          max-width: 24ch;
          color: var(--text-soft);
          font-size: 1rem;
          line-height: 1.75;
        }

        .auth-portal-points {
          display: grid;
          gap: 10px;
          margin-top: 26px;
        }

        .auth-portal-point {
          display: grid;
          gap: 4px;
          padding: 14px 16px;
          border: 1px solid rgba(94, 76, 54, 0.12);
          border-radius: 18px;
          background: rgba(255, 255, 255, 0.66);
          box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.6);
        }

        .auth-portal-point strong {
          color: var(--text);
          font-size: 0.98rem;
          font-weight: 600;
        }

        .auth-portal-point span {
          color: var(--muted);
          font-size: 0.86rem;
          line-height: 1.55;
        }

        .auth-portal-chips {
          display: flex;
          flex-wrap: wrap;
          gap: 10px;
          margin-top: 18px;
        }

        .auth-portal-chip {
          display: inline-flex;
          align-items: center;
          min-height: 34px;
          padding: 0 12px;
          border-radius: 999px;
          border: 1px solid rgba(94, 76, 54, 0.14);
          background: rgba(255, 255, 255, 0.7);
          color: var(--text-soft);
          font-size: 0.8rem;
          letter-spacing: 0.04em;
        }

        .auth-portal-side-bottom {
          display: grid;
          gap: 12px;
        }

        .auth-portal-brand {
          font-family: var(--font-display);
          font-size: 1.5rem;
          letter-spacing: -0.04em;
          color: var(--text);
        }

        .auth-portal-footer {
          color: var(--muted);
          font-size: 0.82rem;
          line-height: 1.6;
        }

        .auth-portal-main {
          display: grid;
          align-content: start;
          gap: 18px;
          padding: 34px 34px 30px;
          background: rgba(255, 253, 248, 0.96);
        }

        .auth-portal-topbar {
          display: flex;
          justify-content: space-between;
          gap: 16px;
          align-items: start;
        }

        .auth-portal-topbar h3 {
          margin: 6px 0 0;
          font-family: var(--font-display);
          font-size: clamp(1.8rem, 2.6vw, 2.7rem);
          line-height: 1.02;
          letter-spacing: -0.04em;
        }

        .auth-portal-topbar p {
          margin: 10px 0 0;
          color: var(--text-soft);
          font-size: 0.98rem;
          line-height: 1.7;
        }

        .auth-portal-topbar .secondary-button {
          align-self: flex-start;
        }

        .auth-portal-switch {
          margin-top: 4px;
        }

        .auth-portal-form {
          padding: 18px;
          border: 1px solid rgba(94, 76, 54, 0.12);
          border-radius: 24px;
          background: rgba(255, 255, 255, 0.72);
          box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.6);
        }

        .auth-portal-form[hidden] {
          display: none !important;
        }

        .auth-portal-main .clip-actions {
          margin-top: 6px;
        }

        .auth-portal-note {
          color: var(--muted);
          font-size: 0.86rem;
          line-height: 1.6;
        }

        @media (max-width: 960px) {
          .auth-portal-panel {
            grid-template-columns: 1fr;
            min-height: auto;
          }

          .auth-portal-side {
            padding: 34px;
            min-height: 260px;
            border-right: 0;
            border-bottom: 1px solid rgba(94, 76, 54, 0.12);
          }

          .auth-portal-main {
            padding: 28px 22px 24px;
          }

          .auth-portal-topbar {
            flex-direction: column;
          }
        }

        @media (max-width: 720px) {
          .auth-portal-shell {
            padding: 12px;
          }

          .auth-portal-panel {
            grid-template-columns: 1fr;
            border-radius: 26px;
          }

          .auth-portal-side {
            display: none;
          }

          .auth-portal-main {
            min-width: 0;
            width: 100%;
            padding: 22px 18px;
          }

          .auth-portal-topbar {
            gap: 12px;
          }

          .auth-portal-topbar h3 {
            font-size: clamp(1.65rem, 7vw, 2.2rem);
          }

          .auth-portal-form {
            padding: 16px;
            border-radius: 22px;
          }

          .auth-inline-field {
            flex-direction: column;
          }

          .auth-inline-field .secondary-button,
          .auth-portal-main .clip-actions > .primary-button,
          .auth-portal-main .clip-actions > .secondary-button {
            width: 100%;
          }
        }
      </style>
    `;
  }

  function renderAuthPortal() {
    return `
      <div class="auth-portal-shell" id="auth-portal">
        <div class="auth-portal-panel">
          <aside class="auth-portal-side">
            <div class="auth-portal-side-top">
              <p class="auth-portal-kicker">PERSONAL INTEL OS</p>
              <h2>${BRAND_NAME}</h2>
              <p class="auth-portal-side-copy">登录后，阅读轨迹、批注判断、摘录线索和收藏都会沉入你的个人情报档案；换设备或切换身份，也能从上次停下的位置继续。</p>
              <div class="auth-portal-points">
                <div class="auth-portal-point">
                  <strong>访客先进入工作区</strong>
                  <span>不登录也能先读 AI、新闻和正文，等需要沉淀内容时再把账号接进来。</span>
                </div>
                <div class="auth-portal-point">
                  <strong>云端接续阅读轨迹</strong>
                  <span>注册完成后，阅读记录、批注、摘录与收藏会回到同一份账户档案。</span>
                </div>
                <div class="auth-portal-point">
                  <strong>把判断沉成知识资产</strong>
                  <span>账号不是门槛，而是让你的线索、观点和笔记形成可长期回看的个人资料层。</span>
                </div>
              </div>
            </div>
            <div class="auth-portal-side-bottom">
              <div class="auth-portal-chips">
                <span class="auth-portal-chip">邮箱验证码</span>
                <span class="auth-portal-chip">密码登录</span>
                <span class="auth-portal-chip">云同步</span>
                <span class="auth-portal-chip">本地可用</span>
              </div>
              <div class="auth-portal-brand">${BRAND_NAME} Account Portal</div>
              <div class="auth-portal-footer">这不是一次性的登录弹窗，而是接住你的阅读轨迹、批注判断和长期线索的独立入口。</div>
            </div>
          </aside>

          <section class="auth-portal-main">
            <div class="auth-portal-topbar">
              <div>
                <p class="auth-portal-kicker">ACCOUNT PORTAL</p>
                <h3>邮箱登录 / 注册</h3>
                <p>登录或注册之后，阅读记录、笔记、摘录和收藏会自动接回你的账户。</p>
              </div>
              <a class="secondary-button" href="./index.html">返回首页</a>
            </div>

            <div class="auth-mode-switch auth-portal-switch" role="tablist" aria-label="登录注册切换">
              <button class="chip-button auth-mode-button is-active" type="button" data-auth-mode="login">登录</button>
              <button class="chip-button auth-mode-button" type="button" data-auth-mode="register">注册</button>
            </div>

            <div class="auth-panel-wrap">
              <form id="login-form" class="login-form auth-form auth-portal-form" data-auth-panel="login">
                <label class="input-group">
                  <span class="field-label">邮箱或名字</span>
                  <input id="login-account" type="text" placeholder="邮箱或名字" autocomplete="username" />
                </label>
                <label class="input-group">
                  <span class="field-label">密码</span>
                  <input id="login-password" type="password" placeholder="输入密码" autocomplete="current-password" />
                </label>
                <div class="clip-actions">
                  <button class="primary-button" type="submit">登录并同步</button>
                  <button class="secondary-button" type="button" data-action="continue-local">继续本地使用</button>
                </div>
                <div class="auth-portal-note">如果你已经注册过，直接输入邮箱或名字和密码即可。</div>
              </form>

              <form id="register-form" class="login-form auth-form auth-portal-form" data-auth-panel="register" hidden>
                <label class="input-group">
                  <span class="field-label">名字</span>
                  <input id="register-name" type="text" placeholder="你想显示的名字" autocomplete="nickname" />
                </label>
                <label class="input-group">
                  <span class="field-label">邮箱</span>
                  <input id="register-email" type="email" placeholder="you@example.com" autocomplete="email" />
                </label>
                <label class="input-group">
                  <span class="field-label">验证码</span>
                  <div class="auth-inline-field">
                    <input id="register-code" type="text" inputmode="numeric" maxlength="6" placeholder="6 位验证码" />
                    <button class="secondary-button" type="button" id="send-code-button">发送验证码</button>
                  </div>
                </label>
                <label class="input-group">
                  <span class="field-label">设置密码</span>
                  <input id="register-password" type="password" placeholder="至少 6 位" autocomplete="new-password" />
                </label>
                <div class="clip-actions">
                  <button class="primary-button" type="submit">注册并登录</button>
                  <button class="secondary-button" type="button" data-action="continue-local">继续本地使用</button>
                </div>
                <div class="auth-portal-note">注册时会先发验证码到邮箱，验证通过后再创建账号。</div>
              </form>
            </div>
          </section>
        </div>
      </div>
    `;
  }

  function hydrateIdentity(current) {
    const chip = document.getElementById("profile-chip");
    const identityCard = document.getElementById("identity-card");
    const name = current.profile.name || "访客";
    const email = current.email || "未登录";
    const endpoint = String(current.profile.preferences.chatEndpoint || "").trim();
    const syncLabel = current.syncStatus === "error" ? "云同步异常" : current.cloudSession ? "云同步已连接" : "仅本地";
    if (chip) {
      chip.textContent = current.cloudSession?.token ? name : "登录 / 注册";
      chip.dataset.action = current.cloudSession?.token ? "logout-session" : "open-auth";
      chip.title = current.cloudSession?.token ? `${name} · ${email}` : "登录或注册";
    }

    if (identityCard) {
      identityCard.innerHTML = `
        <div class="identity-row">
          <span>当前身份</span>
          <strong>${escapeHtml(name)}</strong>
        </div>
        <div class="identity-row">
          <span>邮箱</span>
          <strong>${escapeHtml(email || "未登录")}</strong>
        </div>
        <div class="identity-row">
          <span>AI 接口</span>
          <strong>${escapeHtml(endpoint || "未配置")}</strong>
        </div>
        <div class="identity-row">
          <span>同步状态</span>
          <strong>${escapeHtml(syncLabel)}</strong>
        </div>
        <div class="identity-row">
          <span>收藏 / 稍后读 / 笔记 / 摘录</span>
          <strong>${escapeHtml(`${current.profile.favorites.length} / ${current.profile.later.length} / ${current.profile.notes.length} / ${current.profile.highlights.length}`)}</strong>
        </div>
      `;
    }
  }

  function hydrateFilters() {
    const sourceFilters = document.getElementById("source-filters");
    const tagFilters = document.getElementById("tag-filters");
    const sortSelect = document.getElementById("sort-select");
    const searchInput = document.getElementById("search-input");
    const onlyUnread = document.getElementById("only-unread");
    const baseItems = baseItemsForView(state.activeView);

    const sourceOptions = ["all", ...core.uniqueStrings(baseItems.map((item) => item.sourceName).filter(Boolean)).slice(0, 9)];
    if (!sourceOptions.includes(state.activeSource)) state.activeSource = "all";
    if (sourceFilters) {
      sourceFilters.innerHTML = sourceOptions.map((source) => `
        <button class="chip-button chip-button-small ${state.activeSource === source ? "is-active" : ""}" data-source="${escapeAttr(source)}" type="button">
          ${escapeHtml(source === "all" ? "全部来源" : source)}
        </button>
      `).join("");
      sourceFilters.querySelectorAll("[data-source]").forEach((button) => {
        button.addEventListener("click", () => {
          state.activeSource = button.getAttribute("data-source") || "all";
          renderAll();
        });
      });
    }

    const tagOptions = ["all", ...uniqueTags(baseItems).slice(0, 9)];
    if (!tagOptions.includes(state.activeTag)) state.activeTag = "all";
    if (tagFilters) {
      tagFilters.innerHTML = tagOptions.map((tag) => `
        <button class="chip-button chip-button-small ${state.activeTag === tag ? "is-active" : ""}" data-tag="${escapeAttr(tag)}" type="button">
          ${escapeHtml(tag === "all" ? "全部板块" : tag)}
        </button>
      `).join("");
      tagFilters.querySelectorAll("[data-tag]").forEach((button) => {
        button.addEventListener("click", () => {
          state.activeTag = button.getAttribute("data-tag") || "all";
          renderAll();
        });
      });
    }

    if (sortSelect) sortSelect.value = state.sort;
    if (searchInput) searchInput.value = state.query;
    if (onlyUnread) onlyUnread.classList.toggle("is-active", state.onlyUnread);

    if (onlyUnread && !onlyUnread.dataset.bound) {
      onlyUnread.dataset.bound = "true";
      onlyUnread.addEventListener("click", () => {
        state.onlyUnread = !state.onlyUnread;
        state.profile.preferences.onlyUnread = state.onlyUnread;
        persistProfile(false);
        renderAll();
      });
    }
  }

  function hydrateNotesForm() {
    const form = document.getElementById("clip-form");
    const fields = getClipFormFields();
    if (!form || Object.values(fields).some((field) => !field)) return;

    writeClipDraftToFields(fields, state.profile.clipDraft || {});

    if (state.composeIntent && !form.dataset.autofocused) {
      form.dataset.autofocused = "true";
      window.requestAnimationFrame(() => {
        (fields.title.value ? fields.content : fields.title).focus();
      });
    }

    if (!form.dataset.bound) {
      form.dataset.bound = "true";
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        const note = core.buildNoteFromClip(
          {
            id: state.editingNoteId || `note-${Date.now()}`,
            title: fields.title.value,
            sourceUrl: fields.source.value,
            sourceName: fields.sourceName.value,
            content: fields.content.value,
            tags: fields.tags.value,
            aiSummary: String(state.profile.clipDraft?.aiSummary || "").trim(),
          },
          null,
        );

        core.upsertNote(state.profile, note);
        state.profile.clipDraft = emptyClipDraft();
        state.editingNoteId = "";
        applyClipDraftToForm();
        persistProfile();
        renderAll();
        toast("笔记已保存");
      });

      fields.title.addEventListener("input", syncDraft);
      fields.source.addEventListener("input", syncDraft);
      fields.content.addEventListener("input", syncDraft);
      fields.tags.addEventListener("input", syncDraft);
      fields.sourceName.addEventListener("input", syncDraft);
    }

    function syncDraft() {
      state.profile.clipDraft = {
        ...emptyClipDraft(),
        ...(state.profile.clipDraft || {}),
        title: fields.title.value,
        sourceUrl: fields.source.value,
        sourceName: fields.sourceName.value,
        content: fields.content.value,
        tags: fields.tags.value,
      };
      persistProfile(false);
    }

    function applyClipDraftToForm() {
      writeClipDraftToFields(fields, state.profile.clipDraft || emptyClipDraft());
    }
  }

  function hydrateClipDraftRecovery() {
    const rehydrate = () => {
      if (!document.getElementById("clip-form")) return;
      hydrateNotesForm();
    };
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) rehydrate();
    });
    window.addEventListener("pageshow", rehydrate);
    window.addEventListener("focus", rehydrate);
  }

  function hydrateQuickActions() {
    document.addEventListener("click", handleGlobalAction);
    document.addEventListener("input", handleGlobalInput);
    document.addEventListener("change", handleGlobalChange);
  }

  function hydrateLoginModal() {
    const portal = document.getElementById("auth-portal");
    const loginForm = document.getElementById("login-form");
    const registerForm = document.getElementById("register-form");
    const loginAccountInput = document.getElementById("login-account");
    const loginPasswordInput = document.getElementById("login-password");
    const registerNameInput = document.getElementById("register-name");
    const registerEmailInput = document.getElementById("register-email");
    const registerCodeInput = document.getElementById("register-code");
    const registerPasswordInput = document.getElementById("register-password");
    const sendCodeButton = document.getElementById("send-code-button");
    const authModeButtons = Array.from(document.querySelectorAll("[data-auth-mode]"));
    const authPanels = Array.from(document.querySelectorAll("[data-auth-panel]"));

    if (!portal || !loginForm || !registerForm || !loginAccountInput || !loginPasswordInput || !registerNameInput || !registerEmailInput || !registerCodeInput || !registerPasswordInput || !sendCodeButton) {
      return;
    }

    let authMode = "login";

    const setAuthMode = (nextMode) => {
      authMode = nextMode === "register" ? "register" : "login";
      authModeButtons.forEach((button) => {
        button.classList.toggle("is-active", button.dataset.authMode === authMode);
      });
      authPanels.forEach((panel) => {
        panel.hidden = panel.dataset.authPanel !== authMode;
      });
    };

    const getReturnHref = () => normalizeReturnHref(state.authReturnTo || "./index.html");
    const continueLocal = () => {
      window.location.assign(getReturnHref());
    };

    authModeButtons.forEach((button) => {
      button.addEventListener("click", () => {
        setAuthMode(button.dataset.authMode || "login");
        if (authMode === "login") {
          loginAccountInput.focus();
        } else {
          registerNameInput.focus();
        }
      });
    });

    sendCodeButton.addEventListener("click", async () => {
      const email = core.normalizeEmail(registerEmailInput.value);
      if (!email || !email.includes("@")) {
        toast("先输入有效邮箱");
        return;
      }
      sendCodeButton.disabled = true;
      sendCodeButton.textContent = "发送中...";
      try {
        await core.requestEmailCode(email, registerNameInput.value, undefined, "register");
        toast("验证码已发送");
      } catch (error) {
        toast(`发送失败：${error.message || error}`);
      } finally {
        sendCodeButton.disabled = false;
        sendCodeButton.textContent = "发送验证码";
      }
    });

    loginForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const account = String(loginAccountInput.value || "").trim();
      if (!account) {
        toast("请输入邮箱或名字");
        return;
      }
      if (!String(loginPasswordInput.value || "").trim()) {
        toast("请输入密码");
        return;
      }

      try {
        const result = await core.loginAccount({
          account,
          password: loginPasswordInput.value,
        });
        await finalizeAuthSession(result, "登录成功，云同步已开启");
      } catch (error) {
        toast(`登录失败：${error.message || error}`);
      }
    });

    registerForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const name = String(registerNameInput.value || "").trim();
      const email = core.normalizeEmail(registerEmailInput.value);
      const code = String(registerCodeInput.value || "").trim();
      const password = String(registerPasswordInput.value || "");

      if (!name) {
        toast("请填写名字");
        return;
      }
      if (!email || !email.includes("@")) {
        toast("请输入有效邮箱");
        return;
      }
      if (!code) {
        toast("请先输入验证码");
        return;
      }
      if (password.length < 6) {
        toast("密码至少 6 位");
        return;
      }

      try {
        const result = await core.registerAccount({
          name,
          email,
          code,
          password,
        });
        await finalizeAuthSession(result, "注册成功，云同步已开启", name);
      } catch (error) {
        toast(`注册失败：${error.message || error}`);
      }
    });

    async function finalizeAuthSession(result, successMessage, preferredName = "") {
      const email = core.normalizeEmail(result.email || "");
      const resolvedName = String(preferredName || result.name || result.profile?.name || email.split("@")[0]).trim();
      const localProfile = core.normalizeSyncedProfile(core.loadProfile(email), email, resolvedName);
      const remoteProfile = core.normalizeSyncedProfile({
        ...(result.profile && typeof result.profile === "object" ? result.profile : {}),
        email,
        name: resolvedName,
      }, email, resolvedName);

      core.canonicalizeProfileState(localProfile, payload.items);
      core.canonicalizeProfileState(remoteProfile, payload.items);

      const shouldImportLocal = core.isEmptyProfile(remoteProfile) && !core.isEmptyProfile(localProfile);

      state.email = email;
      state.profile = shouldImportLocal ? localProfile : remoteProfile;
      state.cloudSession = {
        token: result.token,
        email,
        apiBase: core.resolveApiBase(),
      };
      state.syncStatus = "connected";
      core.saveCloudSession(state.cloudSession);
      core.saveState({ email: state.email, profile: state.profile });
      if (shouldImportLocal) {
        await pushCloudProfileSilently();
      }
      hydrateIdentity(state);
      renderAll();
      toast(successMessage);
      if (state.authRoute) {
        window.setTimeout(() => {
          window.location.assign(getReturnHref());
        }, 320);
      }
    }

    portal.addEventListener("click", (event) => {
      const target = event.target.closest("[data-action]");
      if (!target) return;
      if (target.getAttribute("data-action") === "continue-local") {
        continueLocal();
        toast("继续本地使用");
      }
    });
  }

  function handleGlobalAction(event) {
    const target = event.target.closest("[data-action]");
    if (!target) return;
    const action = target.getAttribute("data-action");
    if (!action) return;

    if (action === "toggle-unread") {
      state.onlyUnread = !state.onlyUnread;
      state.profile.preferences.onlyUnread = state.onlyUnread;
      persistProfile(false);
      renderAll();
      return;
    }

    if (action === "logout-session") {
      void promptLogout();
      return;
    }

    if (action === "focus-news") {
      goToView("news");
      return;
    }

    if (action === "focus-ai") {
      goToView("ai");
      return;
    }

    if (action === "focus-highlights") {
      goToView("highlights");
      return;
    }

    if (action === "focus-favorites") {
      goToView("favorites");
      return;
    }

    if (action === "focus-later") {
      goToView("later");
      return;
    }

    if (action === "focus-notes") {
      openNotesHome();
      return;
    }

    if (action === "open-auth") {
      window.location.assign(buildAuthHref());
      return;
    }

    if (action === "open-clipper") {
      openNotesHome();
      return;
    }

    if (action === "reset-clip") {
      state.editingNoteId = "";
      state.profile.clipDraft = emptyClipDraft();
      persistProfile();
      hydrateNotesForm();
      toast("剪藏已清空");
      return;
    }

    if (action === "extract-url") {
      const sourceInput = document.getElementById("clip-source");
      const titleInput = document.getElementById("clip-title");
      const contentInput = document.getElementById("clip-content");
      const sourceNameInput = document.getElementById("clip-source-name");
      const sourceUrl = String(sourceInput?.value || "").trim();
      if (!sourceUrl) {
        toast("先粘贴公众号链接、抖音分享文案或网页链接");
        return;
      }

      const extractionProgress = beginClipExtractionProgress(sourceUrl);
      target.disabled = true;
      target.textContent = "提取中...";

      requestClipExtraction(sourceUrl)
        .then((data) => {
          applyExtractedClipToForm(data, { preserveTitle: true });
          extractionProgress.complete(
            data.mediaType === "douyin-video"
              ? "视频已经下载并转成文本"
              : data.mediaType === "bilibili-video"
                ? "B站视频已经提取并写入文本"
              : data.tool === "wechat-toolkit"
                ? "公众号正文已经下载并写入表单"
                : "网页正文已经写入表单",
          );
          toast(
            data.mediaType === "douyin-video"
              ? "已下载抖音并转成文本"
              : data.mediaType === "bilibili-video"
                ? "已提取 B 站视频正文"
              : data.tool === "wechat-toolkit"
                ? "已通过公众号下载器写入正文"
                : "已把链接正文写入表单",
          );
        })
        .catch((error) => {
          extractionProgress.fail(error.message || String(error));
          toast(`提取失败：${error.message || error}`);
        })
        .finally(() => {
          target.disabled = false;
          target.textContent = CLIP_EXTRACT_BUTTON_LABEL;
        });
      return;
    }

    if (action === "generate-clip-ai") {
      const sourceInput = document.getElementById("clip-source");
      const sourceValue = String(sourceInput?.value || "").trim();
      const currentDraft = readClipDraftFromForm();
      if (!sourceValue && !String(currentDraft.content || "").trim()) {
        toast("先粘贴链接或正文，再让 AI 帮你整理");
        return;
      }

      const generationProgress = beginClipAIGenerationProgress(sourceValue, !String(currentDraft.content || "").trim());
      target.disabled = true;
      target.textContent = "AI 处理中...";

      runClipAIDraftGeneration(currentDraft, generationProgress)
        .then((result) => {
          applyClipAiDraft(result);
          generationProgress.complete("AI 已生成标题、标签和概括");
          toast("AI 已生成标题、标签和概括");
        })
        .catch((error) => {
          generationProgress.fail(error.message || String(error));
          toast(`AI 生成失败：${error.message || error}`);
        })
        .finally(() => {
          target.disabled = false;
          target.textContent = "问 AI";
        });
      return;
    }

    if (action === "transcribe-media") {
      const fileInput = document.getElementById("clip-media-file");
      const file = fileInput?.files?.[0];
      if (!file) {
        toast("先选择一个录音或视频文件");
        return;
      }
      if (!state.cloudSession?.token) {
        toast("上传转文字需要先登录");
        return;
      }

      const uploadProgress = beginClipUploadProgress(file);
      target.disabled = true;
      target.textContent = "上传中...";

      requestMediaTranscription(file, state.cloudSession)
        .then((data) => {
          uploadProgress.complete(data.mediaType === "video-upload" ? "视频已经转成文本" : "录音已经转成文本");
          applyExtractedClipToForm(data, { preserveTitle: true });
          if (fileInput) fileInput.value = "";
          toast(data.mediaType === "video-upload" ? "已完成视频转文字" : "已完成录音转文字");
        })
        .catch((error) => {
          uploadProgress.fail(error.message || String(error));
          toast(`转写失败：${error.message || error}`);
        })
        .finally(() => {
          target.disabled = false;
          target.textContent = "上传转文字";
        });
      return;
    }

    if (action === "prefill-selection") {
      const selection = String(window.getSelection()?.toString() || state.pendingSelection || "").trim();
      const clipTitle = document.getElementById("clip-title");
      const clipContent = document.getElementById("clip-content");
      if (!selection) {
        toast("先在文章里选一段文字，或者打开一篇文章");
        return;
      }
      clipTitle.value = clipTitle.value || "选中内容笔记";
      clipContent.value = clipContent.value ? `${clipContent.value}\n\n${selection}` : selection;
      state.profile.clipDraft = {
        ...emptyClipDraft(),
        ...(state.profile.clipDraft || {}),
        title: clipTitle.value,
        sourceUrl: document.getElementById("clip-source")?.value || "",
        sourceName: document.getElementById("clip-source-name")?.value || "",
        content: clipContent.value,
        tags: document.getElementById("clip-tags")?.value || "",
      };
      persistProfile(false);
      toast("选中文字已写入剪藏");
      return;
    }
  }

  function handleGlobalInput(event) {
    const target = event.target;
    if (target.id === "search-input") {
      state.query = target.value.trim().toLowerCase();
      state.profile.preferences.query = state.query;
      persistProfile(false);
      renderAll();
    }

    if (target.id === "clip-title" || target.id === "clip-source" || target.id === "clip-content" || target.id === "clip-tags" || target.id === "clip-source-name") {
      const aiSummary =
        target.id === "clip-source" || target.id === "clip-content" || target.id === "clip-source-name"
          ? ""
          : String(state.profile.clipDraft?.aiSummary || "");
      state.profile.clipDraft = {
        ...emptyClipDraft(),
        ...(state.profile.clipDraft || {}),
        title: document.getElementById("clip-title").value,
        sourceUrl: document.getElementById("clip-source").value,
        sourceName: document.getElementById("clip-source-name").value,
        content: document.getElementById("clip-content").value,
        tags: document.getElementById("clip-tags").value,
        aiSummary,
      };
      persistProfile(false);
    }
  }

  function handleGlobalChange(event) {
    const target = event.target;
    if (target.id === "sort-select") {
      state.sort = target.value;
      state.profile.preferences.sort = state.sort;
      persistProfile(false);
      renderAll();
      return;
    }

  }

  function renderAll() {
    if (state.authRoute) return;
    renderTabs();
    renderStats();
    if (pageMode === "home") {
      renderDailyPicks();
    } else if (state.activeView === "knowledge") {
      renderNotes();
    } else {
      renderFeed();
    }
    hydrateIdentity(state);
    hydrateFilters();
  }

  function renderTabs() {
    const tabs = document.getElementById("view-tabs");
    if (!tabs) return;
    tabs.innerHTML = core.DEFAULT_FEEDS.map((view) => `
      <a
        class="rail-tab ${state.activeView === view ? "is-active" : ""}"
        href="${escapeAttr(buildViewHref(view))}"
        data-view="${escapeAttr(view)}"
        ${state.activeView === view ? 'aria-current="page"' : ""}
      >
        <span class="rail-tab-label">${escapeHtml(railLabel(view))}</span>
      </a>
    `).join("");
  }

  function renderStats() {
    const profile = state.profile;
    const scopedItems = pageMode === "section" ? baseItemsForView(state.activeView) : payload.items;
    const insightPack = core.buildInsightPack(scopedItems, profile);
    const heroStats = document.getElementById("hero-stats");
    const streamCount = document.getElementById("stream-count");

    if (heroStats) {
      heroStats.innerHTML = [
        statCard("信息流", `${payload.items.length} 条`),
        statCard("收藏", `${profile.favorites.length} 条`),
        statCard("稍后读", `${profile.later.length} 条`),
        statCard("摘录", `${profile.highlights.length} 条`),
      ].join("");
    }

    if (streamCount) {
      const collection = filteredCollection();
      const viewSources = core.uniqueStrings(collection.items.map((item) => item.sourceName).filter(Boolean));
      const scopedReads = collection.items.filter((item) => core.isRead(item, profile)).length;
      const scopedFavorites = collection.items.filter((item) => core.isFavorite(item, profile)).length;
      streamCount.innerHTML = `
        <span class="metric-pill">${escapeHtml(String(viewSources.length))} 来源</span>
        <span class="metric-pill">${escapeHtml(String(scopedReads))} 已读</span>
        <span class="metric-pill">${escapeHtml(String(scopedFavorites))} 收藏</span>
      `;
    }
  }

  function renderFeed() {
    const list = document.getElementById("feed-list");
    const title = document.getElementById("stream-title");
    const copy = document.getElementById("stream-copy");
    if (!list || !title || !copy) return;

    const collection = filteredCollection();
    const viewLabel = core.SECTION_LABELS[state.activeView] || "全部";
    title.textContent = viewLabel === "全部" ? "信息流" : `${viewLabel} 视图`;
    copy.textContent = copyForView(state.activeView);

    if (state.activeView === "knowledge") {
      const notes = collection.notes;
      list.innerHTML = notes.length
        ? notes.map((note) => renderNoteCard(note)).join("")
        : emptyState("还没有笔记。先把一篇文章剪藏进来。");
      bindNoteCardActions();
      return;
    }

    if (state.activeView === "highlights") {
      const highlights = collection.highlights;
      list.innerHTML = highlights.length
        ? highlights.map((highlight) => renderHighlightCard(highlight)).join("")
        : emptyState("还没有高亮摘录。去文章页选一句你想留下的话。");
      bindHighlightActions();
      return;
    }

    if (state.activeView === "insights") {
      list.innerHTML = renderInsightCards();
      bindInsightActions();
      return;
    }

    const items = collection.items;
    list.innerHTML = items.length
      ? items.map((item, index) => renderFeedListRow(item, index === 0)).join("")
      : emptyState(emptyMessageForView(state.activeView));
    bindFeedActions();
  }

  function renderHomeBoards() {
    const aiList = document.getElementById("home-ai-list");
    const newsList = document.getElementById("home-news-list");
    if (aiList) {
      const items = sortItems(payload.items.filter((item) => matchesView(item, "ai"))).slice(0, 6);
      aiList.innerHTML = items.length
        ? items.map((item, index) => renderHeadlineItem(item, index === 0 ? "主线" : `${index + 1}`)).join("")
        : emptyState("AI 板块还没有可展示的更新。");
    }
    if (newsList) {
      const items = sortItems(payload.items.filter((item) => matchesView(item, "news"))).slice(0, 6);
      newsList.innerHTML = items.length
        ? items.map((item, index) => renderHeadlineItem(item, index === 0 ? "主线" : `${index + 1}`)).join("")
        : emptyState("新闻板块还没抓到真实 live 新闻，下一次同步到内容后会直接补进这里。");
    }
    bindFeedActions();
  }

  function filteredCollection() {
    const profile = state.profile;
    const query = String(state.query || "").trim().toLowerCase();
    let items = baseItemsForView(state.activeView);

    if (state.activeSource !== "all") {
      items = items.filter((item) => item.sourceName === state.activeSource);
    }

    if (state.activeTag !== "all") {
      items = items.filter((item) => item.tag === state.activeTag);
    }

    if (state.onlyUnread) {
      items = items.filter((item) => !core.isRead(item, profile));
    }

    if (query) {
      items = items.filter((item) => {
        const haystack = [
          item.title,
          item.summary,
          item.article,
          item.tag,
          item.sourceName,
          ...(item.takeaways || []),
        ]
          .join(" ")
          .toLowerCase();
        return haystack.includes(query);
      });
    }

    items = sortItems(items);
    return { items, notes: filterNotes(query), highlights: filterHighlights(query) };
  }

  function baseItemsForView(view) {
    const profile = state.profile;
    let items = payload.items.slice();

    if (view === "favorites") {
      items = items.filter((item) => core.isFavorite(item, profile));
    } else if (view === "later") {
      items = items.filter((item) => core.isLater(item, profile));
    } else if (view === "ai") {
      items = mergePriorityItems(currentFeedItemsForView("ai"), items.filter((item) => matchesView(item, "ai")));
    } else if (view === "news") {
      items = mergePriorityItems(currentFeedItemsForView("news"), items.filter((item) => matchesView(item, "news")));
    }

    return items;
  }

  function currentFeedItemsForView(view) {
    const feeds = window.INFO_PLATFORM_DATA && window.INFO_PLATFORM_DATA.feeds ? window.INFO_PLATFORM_DATA.feeds : {};
    let rawItems = [];
    if (view === "ai") {
      rawItems = Array.isArray(feeds.ai?.items) ? feeds.ai.items.filter((item) => String(item?.status || "").toLowerCase() === "live") : [];
    } else if (view === "news") {
      rawItems = [
        ...(Array.isArray(feeds.news?.items) ? feeds.news.items : []),
        ...(Array.isArray(feeds.worldChina?.items) ? feeds.worldChina.items : []),
        ...(Array.isArray(feeds.trending?.items) ? feeds.trending.items : []),
        ...(Array.isArray(feeds.businessTech?.items) ? feeds.businessTech.items : []),
        ...(Array.isArray(feeds.creatorIntel?.items) ? feeds.creatorIntel.items : []),
      ].filter((item) => {
        const status = String(item?.status || "").toLowerCase();
        return status && !["seed", "derived"].includes(status);
      });
    }
    if (!rawItems.length) return [];
    const normalized = core.normalizePayload({ items: rawItems });
    return Array.isArray(normalized.items) ? normalized.items : [];
  }

  function mergePriorityItems(priorityItems, allItems) {
    const ordered = [];
    const seen = new Set();
    for (const item of [...(Array.isArray(priorityItems) ? priorityItems : []), ...(Array.isArray(allItems) ? allItems : [])]) {
      const id = String(item?.id || "");
      if (!id || seen.has(id)) continue;
      seen.add(id);
      ordered.push(item);
    }
    return ordered;
  }

  function sortItems(items) {
    const sorted = items.slice();
    const priorityIds = currentPriorityIds();
    if (state.sort === "saved") {
      sorted.sort((left, right) => Number(core.isFavorite(right, state.profile)) - Number(core.isFavorite(left, state.profile)));
      return sorted;
    }

    if (state.sort === "source") {
      sorted.sort((left, right) => {
        const bySource = String(left.sourceName).localeCompare(String(right.sourceName), "zh-CN");
        if (bySource !== 0) return bySource;
        return String(right.publishedAt).localeCompare(String(left.publishedAt));
      });
      return sorted;
    }

    sorted.sort((left, right) => {
      const byPriority = Number(priorityIds.has(String(right.id))) - Number(priorityIds.has(String(left.id)));
      if (byPriority !== 0) return byPriority;
      return String(right.publishedAt).localeCompare(String(left.publishedAt));
    });
    return sorted;
  }

  function currentPriorityIds() {
    if (!payload || !payload.liveFeedIds) return new Set();
    if (state.activeView === "ai") {
      return new Set(payload.liveFeedIds.ai || []);
    }
    if (state.activeView === "news") {
      return new Set([
        ...(payload.liveFeedIds.news || []),
        ...(payload.liveFeedIds.worldChina || []),
        ...(payload.liveFeedIds.trending || []),
        ...(payload.liveFeedIds.businessTech || []),
        ...(payload.liveFeedIds.creatorIntel || []),
      ]);
    }
    return new Set();
  }

  function filterNotes(query) {
    const notes = state.profile.notes.slice();
    if (!query) return notes;
    return notes.filter((note) => {
      const haystack = [note.title, note.body, note.excerpt, note.articleTitle, note.sourceName, note.sourceUrl, ...(note.tags || [])].join(" ").toLowerCase();
      return haystack.includes(query);
    });
  }

  function filterHighlights(query) {
    const highlights = state.profile.highlights.slice().sort((left, right) => String(right.updatedAt || right.createdAt).localeCompare(String(left.updatedAt || left.createdAt)));
    if (!query) return highlights;
    return highlights.filter((highlight) => {
      const haystack = [highlight.quote, highlight.articleTitle, highlight.sourceName, highlight.note, ...(highlight.tags || [])].join(" ").toLowerCase();
      return haystack.includes(query);
    });
  }

  function copyForView(view) {
    switch (view) {
      case "ai":
        return "专看 AI、模型、代理和开发工具更新。";
      case "news":
        return "把综合新闻和热点流收进同一视图。";
      case "highlights":
        return "回看你留下过的句子和摘录，不用重新翻文章。";
      case "knowledge":
        return "把文章、公众号摘录和网页笔记放在一起。";
      case "favorites":
        return "返回你已经收藏过的内容。";
      case "later":
        return "收起暂时没空消化但不想错过的内容。";
      case "insights":
        return "查看来源、热词和阅读节奏的聚合面板。";
      default:
        return "按最新内容浏览你的私人信息流。";
    }
  }

  function getCardTitle(item) {
    return String(item?.display?.cardTitle || item?.title || "").trim();
  }

  function getHomeCardTitle(item) {
    return String(item?.title || item?.display?.cardTitle || "").trim();
  }

  function getListSummary(item) {
    return String(item?.display?.listSummary || item?.summary || item?.heatReason || "").trim();
  }

  function renderFeedCard(item, featured) {
    const isRead = core.isRead(item, state.profile);
    const isFav = core.isFavorite(item, state.profile);
    const isLater = core.isLater(item, state.profile);
    const takeaways = (item.takeaways || [])
      .slice(0, 3)
      .map((point) => `<span>${escapeHtml(point)}</span>`)
      .join("");

    return `
      <article class="feed-card ${featured ? "is-featured" : ""} ${isRead ? "is-read" : ""}" data-id="${escapeAttr(item.id)}">
        <div class="feed-card-inner">
          <div class="feed-meta">
            <span>${escapeHtml(core.shortDate(item.publishedAt))}</span>
            <span class="meta-dot"></span>
            <span>${escapeHtml(item.sourceName)}</span>
            ${isRead ? '<span class="status-pill is-read">已读</span>' : ""}
            ${isFav ? '<span class="status-pill is-fav">收藏</span>' : ""}
            ${isLater ? '<span class="status-pill is-later">稍后读</span>' : ""}
          </div>
          <div class="feed-head">
            <div class="feed-main">
              <div class="feed-topline">
                <span class="tag-pill">${escapeHtml(item.tag || "新闻")}</span>
                <span class="tag-pill tag-pill-soft">${escapeHtml(item.deck || "AI 板块")}</span>
              </div>
              <h3 class="feed-title">
                <a class="feed-link" href="${core.getArticleUrl(item)}" data-action="open-article" data-id="${escapeAttr(item.id)}">${escapeHtml(getCardTitle(item))}</a>
              </h3>
              <p class="feed-summary">${escapeHtml(getListSummary(item))}</p>
            </div>
            <div class="feed-side">${escapeHtml(item.heatReason || "近期值得留意")}</div>
          </div>
          <div class="feed-footer">
            <div class="takeaway-row">${takeaways}</div>
            <div class="card-actions">
              <button class="action-chip ${isFav ? "is-active" : ""}" type="button" data-action="toggle-favorite" data-id="${escapeAttr(item.id)}">${isFav ? "取消收藏" : "收藏"}</button>
              <button class="action-chip ${isLater ? "is-active" : ""}" type="button" data-action="toggle-later" data-id="${escapeAttr(item.id)}">${isLater ? "移出稍后" : "稍后读"}</button>
              <button class="action-chip ${isRead ? "is-active" : ""}" type="button" data-action="toggle-read" data-id="${escapeAttr(item.id)}">${isRead ? "标记未读" : "标记已读"}</button>
              <button class="action-chip" type="button" data-action="copy-link" data-id="${escapeAttr(item.id)}">复制链接</button>
              <button class="action-chip" type="button" data-action="clip-note" data-id="${escapeAttr(item.id)}">去批注</button>
            </div>
          </div>
        </div>
      </article>
    `;
  }

  function renderFeedListRow(item, featured) {
    const isRead = core.isRead(item, state.profile);
    const isFav = core.isFavorite(item, state.profile);
    const isLater = core.isLater(item, state.profile);
    const takeawayText = (item.takeaways || []).slice(0, 2).join(" · ");

    return `
      <article class="stream-row ${featured ? "is-lead" : ""} ${isRead ? "is-read" : ""}" data-id="${escapeAttr(item.id)}">
        <div class="stream-row-main">
          <div class="stream-row-top">
            <span class="stream-index">${featured ? "TOP" : escapeHtml(core.shortDate(item.publishedAt))}</span>
            <span class="stream-meta">${escapeHtml(item.sourceName)}</span>
            <span class="stream-meta">${escapeHtml(item.tag || item.deck || "信息流")}</span>
            ${isRead ? '<span class="status-pill is-read">已读</span>' : ""}
            ${isFav ? '<span class="status-pill is-fav">收藏</span>' : ""}
            ${isLater ? '<span class="status-pill is-later">稍后读</span>' : ""}
          </div>
          <h3 class="stream-row-title">
            <a class="feed-link" href="${core.getArticleUrl(item)}" data-action="open-article" data-id="${escapeAttr(item.id)}">${escapeHtml(getCardTitle(item))}</a>
          </h3>
          <p class="stream-row-summary">${escapeHtml(getListSummary(item))}</p>
          <div class="stream-row-foot">
            <div class="stream-row-note">${escapeHtml(takeawayText || item.deck || "保持这一条在主视野中。")}</div>
            <div class="card-actions stream-actions">
              <button class="action-chip ${isFav ? "is-active" : ""}" type="button" data-action="toggle-favorite" data-id="${escapeAttr(item.id)}">${isFav ? "取消收藏" : "收藏"}</button>
              <button class="action-chip ${isLater ? "is-active" : ""}" type="button" data-action="toggle-later" data-id="${escapeAttr(item.id)}">${isLater ? "移出稍后" : "稍后读"}</button>
              <button class="action-chip" type="button" data-action="clip-note" data-id="${escapeAttr(item.id)}">去批注</button>
            </div>
          </div>
        </div>
      </article>
    `;
  }

  function renderHeadlineItem(item, marker) {
    return `
      <article class="headline-item" data-id="${escapeAttr(item.id)}">
        <div class="headline-marker">${escapeHtml(String(marker || ""))}</div>
        <div class="headline-body">
          <div class="headline-meta">
            <span>${escapeHtml(item.sourceName)}</span>
            <span>${escapeHtml(core.shortDate(item.publishedAt))}</span>
            <span>${escapeHtml(item.tag || item.deck || "信息流")}</span>
          </div>
          <h3 class="headline-title">
            <a class="feed-link" href="${core.getArticleUrl(item)}" data-action="open-article" data-id="${escapeAttr(item.id)}">${escapeHtml(getCardTitle(item))}</a>
          </h3>
          <p class="headline-summary">${escapeHtml(getListSummary(item))}</p>
          <div class="headline-actions">
            <button class="text-action" type="button" data-action="clip-note" data-id="${escapeAttr(item.id)}">去批注</button>
            <a class="text-action" href="${core.getArticleUrl(item)}" data-action="open-article" data-id="${escapeAttr(item.id)}">阅读</a>
          </div>
        </div>
      </article>
    `;
  }

  function renderNoteCard(note) {
    const isSelectionNote = note.kind === "selection-note";
    const articleLink = isSelectionNote
      ? (note.articleId ? `./article.html?id=${encodeURIComponent(String(note.articleId))}` : "")
      : `./article.html?id=${encodeURIComponent(`note:${String(note.id || "").trim()}`)}`;
    return `
      <article class="note-card" data-note-id="${escapeAttr(note.id)}">
        <div class="note-head">
          <div>
            <div class="note-kicker">${escapeHtml(isSelectionNote ? "句子批注" : note.kind === "clip" ? "网页剪藏" : "手写笔记")}</div>
            <h3 class="note-title">${
              articleLink
                ? `<a class="feed-link" href="${escapeAttr(articleLink)}">${escapeHtml(isSelectionNote ? (note.articleTitle || note.title) : note.title)}</a>`
                : `<button class="note-title-button" type="button" data-action="open-note-view" data-note-id="${escapeAttr(note.id)}">${escapeHtml(isSelectionNote ? (note.articleTitle || note.title) : note.title)}</button>`
            }</h3>
          </div>
          <div class="note-date">${escapeHtml(core.formatDateTime(note.updatedAt || note.createdAt))}</div>
        </div>
        ${isSelectionNote && note.excerpt ? `<blockquote class="highlight-quote note-quote">“${escapeHtml(note.excerpt)}”</blockquote>` : ""}
        <p class="note-body">${escapeHtml(note.body || "还没有写下批注内容。")}</p>
        ${isSelectionNote ? `<div class="note-source-line">摘自：${articleLink ? `<a class="source-link" href="${escapeAttr(articleLink)}">${escapeHtml(note.articleTitle || "原文")}</a>` : escapeHtml(note.articleTitle || note.sourceName || "原文")}</div>` : ""}
        <div class="note-meta">
          ${isSelectionNote && note.sourceName ? `<span class="mini-pill">${escapeHtml(note.sourceName)}</span>` : ""}
          ${Array.isArray(note.tags) && note.tags.length ? note.tags.map((tag) => `<span class="mini-pill">${escapeHtml(tag)}</span>`).join("") : ""}
        </div>
        <div class="card-actions">
          ${isSelectionNote ? "" : `<button class="action-chip" type="button" data-action="edit-note" data-note-id="${escapeAttr(note.id)}">编辑</button>`}
          <button class="action-chip" type="button" data-action="delete-note" data-note-id="${escapeAttr(note.id)}">删除</button>
          ${articleLink ? `<a class="action-chip action-link" href="${escapeAttr(articleLink)}">${escapeHtml(isSelectionNote ? "查看原文" : "阅读全文")}</a>` : ""}
          ${!articleLink && note.sourceUrl ? `<a class="action-chip action-link" href="${escapeAttr(note.sourceUrl)}" target="_blank" rel="noreferrer">原链接</a>` : ""}
        </div>
      </article>
    `;
  }

  function renderHighlightCard(highlight) {
    return `
      <article class="note-card highlight-card" data-highlight-id="${escapeAttr(highlight.id)}">
        <div class="note-head">
          <div>
            <div class="note-kicker">高亮摘录</div>
            <h3 class="note-title">${escapeHtml(highlight.articleTitle || "未标注文章")}</h3>
          </div>
          <div class="note-date">${escapeHtml(core.formatDateTime(highlight.updatedAt || highlight.createdAt))}</div>
        </div>
        <blockquote class="highlight-quote">“${escapeHtml(highlight.quote)}”</blockquote>
        ${highlight.note ? `<p class="note-body">${escapeHtml(highlight.note)}</p>` : ""}
        <div class="note-meta">
          ${highlight.sourceName ? `<span class="mini-pill">${escapeHtml(highlight.sourceName)}</span>` : ""}
          ${(highlight.tags || []).map((tag) => `<span class="mini-pill">${escapeHtml(tag)}</span>`).join("")}
        </div>
        <div class="card-actions">
          ${highlight.sourceUrl ? `<a class="action-chip action-link" href="${escapeAttr(highlight.sourceUrl)}" target="_blank" rel="noreferrer">原文</a>` : ""}
          <button class="action-chip" type="button" data-action="copy-highlight" data-highlight-id="${escapeAttr(highlight.id)}">复制句子</button>
          <button class="action-chip" type="button" data-action="delete-highlight" data-highlight-id="${escapeAttr(highlight.id)}">删除</button>
        </div>
      </article>
    `;
  }

  function renderInsightCards() {
    const pack = core.buildInsightPack(payload.items, state.profile);
    return `
      <div class="insight-card insight-card-wide">
        <div class="insight-title">来源地图</div>
        <div class="insight-list">
          ${pack.topSources.slice(0, 8).map((entry) => `<div class="insight-row"><span>${escapeHtml(entry.label)}</span><strong>${escapeHtml(String(entry.count))}</strong></div>`).join("")}
        </div>
      </div>
      <div class="insight-card">
        <div class="insight-title">热词</div>
        <div class="insight-pills">
          ${pack.topTags.slice(0, 10).map((entry) => `<span class="mini-pill">${escapeHtml(entry.label)} · ${escapeHtml(String(entry.count))}</span>`).join("")}
        </div>
      </div>
      <div class="insight-card">
        <div class="insight-title">阅读节奏</div>
        <div class="insight-list">
          <div class="insight-row"><span>总内容</span><strong>${escapeHtml(String(pack.total))}</strong></div>
          <div class="insight-row"><span>已读</span><strong>${escapeHtml(String(pack.readCount))}</strong></div>
          <div class="insight-row"><span>收藏</span><strong>${escapeHtml(String(pack.favoriteCount))}</strong></div>
          <div class="insight-row"><span>稍后读</span><strong>${escapeHtml(String(pack.laterCount))}</strong></div>
        </div>
      </div>
      <div class="insight-card">
        <div class="insight-title">功能提示</div>
        <div class="insight-pills">
          ${core.FEATURE_CATALOG.slice(0, 6).map((feature) => `<span class="mini-pill">${escapeHtml(feature.title)}</span>`).join("")}
        </div>
      </div>
    `;
  }

  function renderFeatureGrid() {
    const grid = document.getElementById("feature-grid");
    if (!grid) return;
    grid.innerHTML = core.FEATURE_CATALOG.map((feature) => `
      <article class="feature-card">
        <div class="feature-title">${escapeHtml(feature.title)}</div>
        <p class="feature-copy">${escapeHtml(feature.copy)}</p>
      </article>
    `).join("");
  }

  function estimateTitleVisualWeight(title) {
    const raw = String(title || "").trim();
    if (!raw) return 0;
    const withoutWhitespace = raw.replace(/\s+/g, "");
    let score = 0;
    for (const char of withoutWhitespace) {
      score += /[\u4e00-\u9fff]/.test(char) ? 2 : 1;
    }
    return score;
  }

  function getDailyLeadMetaPills(item) {
    const pills = [item.deck || item.tag || "信息流", item.sourceName || "未标注来源"].filter(Boolean);
    const titleWeight = estimateTitleVisualWeight(item.title);
    return titleWeight >= 32 ? pills.slice(0, 1) : pills.slice(0, 2);
  }

  function getDailyLeadTitleClass(item) {
    return estimateTitleVisualWeight(item.title) >= 32 ? "daily-lead-title is-condensed" : "daily-lead-title";
  }

  function escapeRegex(value) {
    return String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function compactTextLength(value) {
    return String(value || "")
      .replace(/\s+/g, "")
      .replace(/[，。、“”‘’：:；;！!？?（）()《》〈〉【】\[\]·,.-]/g, "")
      .trim().length;
  }

  function measureHomeTextUnits(value) {
    return Array.from(String(value || "")).reduce((total, char) => {
      if (!char.trim()) return total + 0.24;
      if (/[\u4e00-\u9fff]/.test(char)) return total + 1;
      if (/[A-Z]/.test(char)) return total + 0.68;
      if (/[a-z]/.test(char)) return total + 0.54;
      if (/[0-9]/.test(char)) return total + 0.5;
      if (/[，。、“”‘’：:；;！!？?（）()《》〈〉【】\[\]·,.-]/.test(char)) return total + 0.2;
      return total + 0.42;
    }, 0);
  }

  function stripHomeSummaryNoise(value, item) {
    let text = String(value || "").replace(/\s+/g, " ").trim();
    if (!text) return "";

    const sourceName = String(item?.sourceName || "").replace(/^www\./i, "").trim();
    const publishedAt = String(item?.publishedAt || "").trim();
    const title = String(item?.title || "").trim();

    if (sourceName) {
      const escapedSource = escapeRegex(sourceName);
      text = text
        .replace(new RegExp(`^据?\\s*${escapedSource}\\s*(报道|称|表示|指出|发布|更新的?|消息显示|FAQ显示)?[：:，,\\s]*`, "i"), "")
        .replace(new RegExp(`^来自\\s*${escapedSource}\\s*的\\s*(更新|报道)?[：:，,\\s]*`, "i"), "");
    }

    text = text
      .replace(/\s*usage caps?\s*/gi, "使用上限")
      .replace(/\bFAQ\b/g, "帮助页")
      .replace(/帮助页\s+显示/g, "帮助页显示")
      .replace(/\bdemand response\b/gi, "需求响应")
      .replace(/^(据|在|截至)?\s*20\d{2}\s*年\s*\d{1,2}\s*月\s*\d{1,2}\s*日[^，。；:：]{0,24}[，,:：]\s*/, "")
      .replace(/^(真正值得看的是|最值得看的是|值得关注的是|真正重要的点是|真正的变化不是|它想传达的，不只是|它最值得看的地方，不是)\s*/, "")
      .replace(/([。！？!?；;]\s*)(真正值得看的是|最值得看的是|值得关注的是|真正重要的点是|真正的变化不是|它想传达的，不只是|它最值得看的地方，不是)\s*/g, "$1")
      .replace(/^(当前批次的真实来源更新里，这条内容适合进入.+板块。)\s*/u, "");

    if (publishedAt) {
      text = text.replace(new RegExp(escapeRegex(publishedAt), "g"), "");
    }

    if (title && text.startsWith(title)) {
      text = text.slice(title.length);
    }

    return text
      .replace(/([\u4e00-\u9fff])\s+(AI|API|GPU|GPUs|LLM|AIGC|DoD|US|EU)(?=[\u4e00-\u9fff])/g, "$1$2")
      .replace(/(AI|API|GPU|GPUs|LLM|AIGC|DoD|US|EU)\s+([\u4e00-\u9fff])/g, "$1$2")
      .replace(/^[，,。；;：:\s]+|[，,。；;：:\s]+$/g, "")
      .trim();
  }

  function firstHomeSentence(value) {
    const text = String(value || "").trim();
    if (!text) return "";
    const parts = text
      .split(/[。！？!?；;：:\n]/)
      .map((part) => part.trim())
      .filter(Boolean);
    return parts[0] || text;
  }

  function splitHomeClauses(value) {
    return String(value || "")
      .split(/[。！？!?；;\n]+/)
      .flatMap((segment) => segment.split(/[，,、：:]/))
      .map((segment) => segment.trim())
      .filter(Boolean);
  }

  function truncateByCompactLength(value, maxLength) {
    const text = String(value || "").trim();
    if (!text) return "";

    let normalizedLength = 0;
    let output = "";

    for (const char of text) {
      const nextLength = compactTextLength(char);
      if (normalizedLength && normalizedLength + nextLength > maxLength) {
        return `${output.trimEnd()}…`;
      }
      output += char;
      normalizedLength += nextLength;
    }

    return output.trim();
  }

  function truncateByHomeUnits(value, maxUnits) {
    const text = String(value || "").trim();
    if (!text) return "";

    let units = 0;
    let output = "";

    for (const char of text) {
      const nextUnits = measureHomeTextUnits(char);
      if (output && units + nextUnits > maxUnits) {
        return `${output.trimEnd()}…`;
      }
      output += char;
      units += nextUnits;
    }

    return output.trim();
  }

  function hasPreclampedCopy(value) {
    return /…$|\.{3}$/.test(String(value || "").trim());
  }

  function buildHomeLeadCandidate(value, item, options = {}) {
    const minUnits = options.minUnits ?? 54;
    const maxUnits = options.maxUnits ?? 96;
    const cleaned = stripHomeSummaryNoise(value, item);
    if (!cleaned) return "";

    const clauses = splitHomeClauses(cleaned);
    if (!clauses.length) {
      return truncateByHomeUnits(cleaned, maxUnits);
    }

    let combined = "";
    for (const clause of clauses) {
      const next = combined ? `${combined}，${clause}` : clause;
      if (measureHomeTextUnits(next) > maxUnits) break;
      combined = next;
    }

    if (combined && measureHomeTextUnits(combined) >= minUnits) {
      return combined;
    }

    return truncateByHomeUnits(cleaned, maxUnits);
  }

  function buildHomeLeadSummary(item) {
    const displaySummary = String(item?.display?.homeLeadSummary || "").trim();
    if (displaySummary && !hasPreclampedCopy(displaySummary)) {
      return truncateByHomeUnits(stripHomeSummaryNoise(displaySummary, item), 132) || displaySummary;
    }
    const candidates = [
      item?.summary,
      item?.heatReason,
      Array.isArray(item?.takeaways) ? item.takeaways[0] : "",
      item?.title,
    ];

    for (const candidate of candidates) {
      const summary = buildHomeLeadCandidate(candidate, item);
      if (!summary) continue;

      if (measureHomeTextUnits(summary) >= 38) {
        return summary;
      }

      const extra = buildHomeLeadCandidate(item?.heatReason, item, { minUnits: 18, maxUnits: 34 });
      if (extra && extra !== summary) {
        return buildHomeLeadCandidate(`${summary}，${extra}`, item, { minUnits: 58, maxUnits: 104 }) || summary;
      }

      return summary;
    }

    return "今天最值得读的主线内容已进入首页主读位。";
  }

  function compactHomeSummaryCandidate(value, item) {
    const cleaned = stripHomeSummaryNoise(value, item)
      .replace(/^.+板块已补进/u, "")
      .replace(/^来源[:：]\s*/u, "")
      .replace(/^当前批次的真实来源更新里，/u, "")
      .replace(/^这条内容(可以|适合)作为/u, "")
      .replace(/^[^，。；:：]{0,18}(下线|调整|更新|回撤|禁令|要求)意味着/u, "")
      .replace(/^(它把|它会把|这次|这条消息|这条新闻|这件事)([^，。；:：]{0,10})?(说明|意味着|暴露了|揭示了)/u, "")
      .replace(/的成熟阶段$/u, "")
      .trim();

    if (!cleaned) return "";

    const maxUnits = 56;
    const primary = [firstHomeSentence(cleaned), cleaned, splitHomeClauses(cleaned).slice(0, 2).join("，")]
      .map((entry) => String(entry || "").trim())
      .filter(Boolean);

    for (const entry of primary) {
      const normalized = entry.replace(/\s+/g, " ").trim();
      if (!normalized) continue;
      const visualLength = measureHomeTextUnits(normalized);
      if (visualLength >= 12) {
        return truncateByCompactLength(visualLength <= maxUnits ? normalized : truncateByHomeUnits(normalized, maxUnits), 50);
      }
    }

    let fallback = "";
    const variants = [
      ...cleaned
        .split(/[，,、：:]/)
        .map((part) => part.trim())
        .filter(Boolean),
    ];

    for (const variant of variants) {
      const normalized = String(variant || "")
        .replace(/\s+/g, "")
        .replace(/[。！!？?；;，,：:]+$/g, "")
        .trim();
      if (!normalized) continue;
      if (/^(的|了|并|且|将|会|在|向|把)/.test(normalized)) continue;
      if (/(FAQ显示|更新显示|报道|表示|指出|发布|称)$/.test(normalized) && compactTextLength(normalized) <= 8) continue;
      const visualLength = measureHomeTextUnits(normalized);
      if (visualLength >= 12 && visualLength <= maxUnits) {
        return truncateByCompactLength(normalized, 50);
      }

      if (!fallback && visualLength > maxUnits) {
        fallback = truncateByCompactLength(truncateByHomeUnits(normalized, maxUnits), 50);
      }
    }

    return fallback;
  }

  function buildHomeCompactSummary(item) {
    const displaySummary = String(item?.display?.homeCompactSummary || "").trim();
    if (displaySummary && !hasPreclampedCopy(displaySummary)) {
      return compactHomeSummaryCandidate(displaySummary, item) || truncateByCompactLength(displaySummary, 50);
    }
    const sources = [
      item?.summary,
      item?.heatReason,
      Array.isArray(item?.takeaways) ? item.takeaways[0] : "",
      firstHomeSentence(item?.summary || ""),
    ];

    for (const source of sources) {
      const compact = compactHomeSummaryCandidate(source, item);
      if (compact) return compact;
    }

    return "";
  }

  function renderDailyPicks() {
    const grid = document.getElementById("daily-picks-grid");
    if (!grid) return;
    const picks = buildHomeDailyPicks();
    if (!picks.length) {
      grid.innerHTML = emptyState("当前还没有足够内容生成今日必读。");
      bindFeedActions();
      return;
    }

    const [lead, ...rest] = picks;
    const leadPills = getDailyLeadMetaPills(lead);
    const leadSummary = buildHomeLeadSummary(lead);
    grid.innerHTML = `
      <div class="daily-editorial-layout">
        <article class="daily-lead-card">
          <div class="story-kicker">今日主读</div>
          <div class="daily-pick-head">
            ${leadPills.map((pill) => `<span class="mini-pill">${escapeHtml(pill)}</span>`).join("")}
          </div>
          <h3 class="${escapeAttr(getDailyLeadTitleClass(lead))}">${escapeHtml(getHomeCardTitle(lead))}</h3>
          <p class="daily-lead-summary">${escapeHtml(leadSummary)}</p>
          <div class="card-actions editorial-actions">
            <a class="action-chip action-link" href="${core.getArticleUrl(lead)}" data-action="open-article" data-id="${escapeAttr(lead.id)}">阅读全文</a>
            <button class="action-chip" type="button" data-action="clip-note" data-id="${escapeAttr(lead.id)}">去批注</button>
          </div>
        </article>
        <div class="daily-secondary-list">
          ${rest.map((item, index) => {
            const compactSummary = buildHomeCompactSummary(item);
            return `
              <article class="daily-secondary-card">
                <div class="story-kicker">补充 ${index + 1}</div>
                <div class="daily-pick-head">
                  <span class="mini-pill">${escapeHtml(item.deck || item.tag || "信息流")}</span>
                  <span class="mini-pill">${escapeHtml(item.sourceName || "未标注来源")}</span>
                </div>
                <h3 class="daily-secondary-title">${escapeHtml(getHomeCardTitle(item))}</h3>
                <p class="daily-secondary-summary${compactSummary ? "" : " is-empty"}">${escapeHtml(compactSummary || "摘要占位")}</p>
                <div class="card-actions editorial-actions">
                  <a class="action-chip action-link" href="${core.getArticleUrl(item)}" data-action="open-article" data-id="${escapeAttr(item.id)}">阅读全文</a>
                  <button class="action-chip" type="button" data-action="clip-note" data-id="${escapeAttr(item.id)}">去批注</button>
                </div>
              </article>
            `;
          }).join("")}
        </div>
      </div>
    `;
    bindFeedActions();
  }

  function renderHomeWorkstrip() {
    const aiLead = pickHomeLead(sortItems(payload.items.filter((item) => isHomePickCandidate(item))), "ai");
    const newsLead = pickHomeLead(sortItems(payload.items.filter((item) => isHomePickCandidate(item))), "news");
    const latestSelectionNote = state.profile.notes
      .filter((note) => note.kind === "selection-note")
      .sort((left, right) => String(right.updatedAt || right.createdAt).localeCompare(String(left.updatedAt || left.createdAt)))[0];

    return `
      <a class="workstrip-link" href="./section.html?view=ai">
        <div class="workstrip-label">进入 AI 版块</div>
        <strong>${escapeHtml(getHomeCardTitle(aiLead) || "查看模型、代理和开发工具更新")}</strong>
        <span>${escapeHtml(aiLead?.sourceName || "继续从 AI 主线往下读")}</span>
      </a>
      <a class="workstrip-link" href="./section.html?view=news">
        <div class="workstrip-label">进入新闻版块</div>
        <strong>${escapeHtml(getHomeCardTitle(newsLead) || "查看世界、中国与商业科技新闻")}</strong>
        <span>${escapeHtml(newsLead?.sourceName || "从实时新闻线索切进完整信息流")}</span>
      </a>
      <a class="workstrip-link" href="${escapeAttr(latestSelectionNote?.articleId ? `./article.html?id=${encodeURIComponent(String(latestSelectionNote.articleId))}` : "./section.html?view=knowledge&compose=1")}">
        <div class="workstrip-label">继续做笔记</div>
        <strong>${escapeHtml(latestSelectionNote?.excerpt || "把公众号链接、选句批注和网页剪藏沉淀下来")}</strong>
        <span>${escapeHtml(latestSelectionNote?.articleTitle || "打开知识库工作台继续整理")}</span>
      </a>
    `;
  }

  function buildHomeDailyPicks() {
    const sorted = sortItems(payload.items.filter((item) => isHomePickCandidate(item)));
    const picks = [];
    const aiLead = pickHomeLead(sorted, "ai");
    const newsLead = pickHomeLead(sorted, "news");

    if (aiLead) picks.push(aiLead);
    if (newsLead && !picks.some((item) => String(item.id) === String(newsLead.id))) picks.push(newsLead);

    for (const item of sorted) {
      if (picks.some((entry) => String(entry.id) === String(item.id))) continue;
      picks.push(item);
      if (picks.length === 3) break;
    }

    const ranked = picks
      .slice(0, 3)
      .sort((left, right) => scoreHomePick(right) - scoreHomePick(left) || String(right.publishedAt).localeCompare(String(left.publishedAt)));

    const [lead, ...rest] = ranked;
    return lead ? [lead, ...rest] : [];
  }

  function scoreHomePick(item) {
    return scoreHomeLead(item, isStrictAiStory(item) ? "ai" : "news");
  }

  function pickHomeLead(items, view) {
    const candidates = items
      .filter((item) => (view === "ai" ? isStrictAiStory(item) : isStrictNewsStory(item)))
      .slice()
      .sort((left, right) => scoreHomeLead(right, view) - scoreHomeLead(left, view) || String(right.publishedAt).localeCompare(String(left.publishedAt)));
    return candidates[0] || null;
  }

  function isHomePickCandidate(item) {
    const kind = String(item?.kind || item?.feedKey || "").trim();
    const status = String(item?.status || "").toLowerCase();
    const sourceName = String(item?.sourceName || "");
    if (!String(item?.sourceUrl || "").trim()) return false;
    if (["knowledge", "insights", "favorites", "later"].includes(kind)) return false;
    if (status && status !== "live") return false;
    if (/平台示例|平台归纳/.test(sourceName)) return false;
    return true;
  }

  function isStrictAiStory(item) {
    return String(item?.kind || item?.feedKey || "").trim() === "ai";
  }

  function isStrictNewsStory(item) {
    return ["news", "worldChina", "trending", "businessTech", "creatorIntel"].includes(String(item?.kind || item?.feedKey || "").trim());
  }

  function scoreHomeLead(item, view) {
    const title = String(item?.title || "");
    const sourceName = String(item?.sourceName || "");
    const sourceUrl = String(item?.sourceUrl || "");
    const publishedAt = Number(String(item?.publishedAt || "").replaceAll("-", "")) || 0;
    let score = publishedAt;

    if (view === "ai") {
      if (/[一-龥]/.test(title)) score += 5000;
      if (/openai|anthropic|google|mistral|business insider|techcrunch|venturebeat|openai help center/i.test(`${sourceName} ${sourceUrl} ${title}`)) score += 3000;
      if (/github\.com/i.test(sourceUrl)) score -= 4000;
    } else {
      if (/reuters|apnews|bbc|cnn|cnbc/i.test(`${sourceName} ${sourceUrl}`)) score += 1500;
      if (/stocks to buy now|top stories|daily digest|get out of anything/i.test(title.toLowerCase())) score -= 3000;
    }

    return score;
  }

  function renderTrends() {
    const grid = document.getElementById("trend-grid");
    if (!grid) return;
    const pack = core.buildInsightPack(payload.items, state.profile);
    const topStory = payload.items[0];
    grid.innerHTML = `
      <div class="trend-row">
        <span>最近同步</span>
        <strong>${escapeHtml(core.formatDateTime(payload.updatedAt))}</strong>
      </div>
      <div class="trend-row">
        <span>同步节奏</span>
        <strong>${escapeHtml(payload.schedule)}</strong>
      </div>
      <div class="trend-row">
        <span>来源覆盖</span>
        <strong>${escapeHtml(String(pack.sourceCount))} 个来源</strong>
      </div>
      <div class="trend-row">
        <span>最新热条</span>
        <strong>${escapeHtml(topStory ? topStory.title : "暂无内容")}</strong>
      </div>
      <div class="trend-row">
        <span>本地笔记</span>
        <strong>${escapeHtml(String(state.profile.notes.length))} 条</strong>
      </div>
    `;
  }

  function renderNotes() {
    const list = document.getElementById("notes-list");
    if (!list) return;
    const notes = state.profile.notes.slice().sort((left, right) => String(right.updatedAt || right.createdAt).localeCompare(String(left.updatedAt || left.createdAt)));
    list.innerHTML = notes.length
      ? notes.map((note) => renderNoteCard(note)).join("")
      : '<div class="empty-state">当前还没有笔记。把公众号链接或文章摘录粘进来就能开始积累。</div>';
    bindNoteCardActions();
  }

  function renderHighlightsLibrary() {
    const grid = document.getElementById("highlights-grid");
    const count = document.getElementById("highlight-count");
    if (!grid || !count) return;
    const highlights = state.profile.highlights.slice().sort((left, right) => String(right.updatedAt || right.createdAt).localeCompare(String(left.updatedAt || left.createdAt)));
    count.innerHTML = `<span class="metric-pill">${escapeHtml(String(highlights.length))} 条摘录</span>`;
    grid.innerHTML = highlights.length
      ? highlights.slice(0, 6).map((highlight) => renderCompactHighlight(highlight)).join("")
      : '<div class="empty-state">你还没有留下高亮摘录。去文章页选一句你想长期保留的话。</div>';
    bindHighlightActions();
  }

  function bindFeedActions() {
    document.querySelectorAll("[data-action='toggle-favorite']").forEach((button) => {
      button.addEventListener("click", () => toggleStateField("favorites", button.dataset.id));
    });
    document.querySelectorAll("[data-action='toggle-later']").forEach((button) => {
      button.addEventListener("click", () => toggleStateField("later", button.dataset.id));
    });
    document.querySelectorAll("[data-action='toggle-read']").forEach((button) => {
      button.addEventListener("click", () => toggleStateField("read", button.dataset.id));
    });
    document.querySelectorAll("[data-action='copy-link']").forEach((button) => {
      button.addEventListener("click", () => {
        const item = payload.items.find((entry) => String(entry.id) === String(button.dataset.id));
        copyText(core.getPublicSourceUrl(item));
      });
    });
    document.querySelectorAll("[data-action='clip-note']").forEach((button) => {
      button.addEventListener("click", () => {
        const item = payload.items.find((entry) => String(entry.id) === String(button.dataset.id));
        if (!item) return;
        window.location.assign(core.getArticleUrl(item));
      });
    });
    document.querySelectorAll("[data-action='open-article']").forEach((link) => {
      link.addEventListener("click", () => markItemRead(link.dataset.id));
    });
  }

  function bindNoteCardActions() {
    document.querySelectorAll("[data-action='open-note-view']").forEach((button) => {
      button.addEventListener("click", () => {
        openNoteView(button.dataset.noteId);
      });
    });

    document.querySelectorAll("[data-action='edit-note']").forEach((button) => {
      button.addEventListener("click", () => {
        const note = state.profile.notes.find((entry) => String(entry.id) === String(button.dataset.noteId));
        if (!note) return;
        if (note.kind === "selection-note" && note.articleId) {
          window.location.assign(`./article.html?id=${encodeURIComponent(String(note.articleId))}`);
          return;
        }
        state.editingNoteId = note.id;
        state.profile.clipDraft = {
          ...emptyClipDraft(),
          title: note.title || "",
          sourceUrl: note.sourceUrl || "",
          sourceName: note.sourceName || "",
          content: note.body || "",
          tags: (note.tags || []).join(", "),
          aiSummary: String(note.aiSummary || "").trim(),
        };
        persistProfile(false);
        const titleField = document.getElementById("clip-title");
        const sourceField = document.getElementById("clip-source");
        const sourceNameField = document.getElementById("clip-source-name");
        const contentField = document.getElementById("clip-content");
        const tagsField = document.getElementById("clip-tags");
        if (titleField && sourceField && sourceNameField && contentField && tagsField) {
          titleField.value = note.title || "";
          sourceField.value = note.sourceUrl || "";
          sourceNameField.value = note.sourceName || "";
          contentField.value = note.body || "";
          tagsField.value = (note.tags || []).join(", ");
          document.getElementById("notes")?.scrollIntoView({ behavior: "smooth", block: "start" });
        } else {
          openNotesHome();
          return;
        }
        toast("笔记已载入编辑");
      });
    });

    document.querySelectorAll("[data-action='delete-note']").forEach((button) => {
      button.addEventListener("click", () => {
        if (!confirm("删除这条笔记？")) return;
        core.removeNote(state.profile, button.dataset.noteId);
        if (String(state.activeNoteViewId || "") === String(button.dataset.noteId || "")) {
          closeNoteView();
        }
        persistProfile();
        renderAll();
        toast("笔记已删除");
      });
    });

    document.querySelectorAll("[data-action='close-note-view']").forEach((button) => {
      button.addEventListener("click", closeNoteView);
    });
  }

  function openNoteView(noteId) {
    const note = state.profile.notes.find((entry) => String(entry.id) === String(noteId));
    if (!note) return;
    state.activeNoteViewId = String(note.id);
    const modal = document.getElementById("note-view-modal");
    const title = document.getElementById("note-view-title");
    const kicker = document.getElementById("note-view-kicker");
    const meta = document.getElementById("note-view-meta");
    const source = document.getElementById("note-view-source");
    const body = document.getElementById("note-view-body");
    if (!modal || !title || !kicker || !meta || !source || !body) return;

    const kindLabel = note.kind === "clip" ? "网页剪藏" : note.kind === "selection-note" ? "句子批注" : "手写笔记";
    title.textContent = String(note.articleTitle || note.title || "未命名内容");
    kicker.textContent = note.kind === "clip" ? "这里展示你保存下来的剪藏全文。" : "这里展示这条笔记对应的完整内容。";
    meta.innerHTML = [
      `<span class="mini-pill">${escapeHtml(kindLabel)}</span>`,
      note.sourceName ? `<span class="mini-pill">${escapeHtml(note.sourceName)}</span>` : "",
      `<span class="mini-pill">${escapeHtml(core.formatDateTime(note.updatedAt || note.createdAt))}</span>`,
      ...(Array.isArray(note.tags) ? note.tags.map((tag) => `<span class="mini-pill">${escapeHtml(tag)}</span>`) : []),
    ]
      .filter(Boolean)
      .join("");

    if (note.articleId) {
      source.innerHTML = `<span>关联文章</span><a class="source-link" href="./article.html?id=${encodeURIComponent(String(note.articleId))}">${escapeHtml(note.articleTitle || "打开原文")}</a>`;
    } else if (note.sourceUrl) {
      source.innerHTML = `<span>原始链接</span><a class="source-link" href="${escapeAttr(note.sourceUrl)}" target="_blank" rel="noreferrer">${escapeHtml(note.sourceUrl)}</a>`;
    } else {
      source.innerHTML = "";
    }

    body.innerHTML = renderNoteViewBody(note);
    modal.hidden = false;
  }

  function closeNoteView() {
    state.activeNoteViewId = "";
    const modal = document.getElementById("note-view-modal");
    if (modal) modal.hidden = true;
  }

  function renderNoteViewBody(note) {
    const sections = [];
    if (note.excerpt) {
      sections.push(`<blockquote class="highlight-quote note-view-quote">“${escapeHtml(note.excerpt)}”</blockquote>`);
    }
    const paragraphs = String(note.body || "")
      .split(/\n{2,}/)
      .map((block) => block.trim())
      .filter(Boolean)
      .map((block) => `<p>${escapeHtml(block)}</p>`)
      .join("");
    sections.push(paragraphs || '<p>这条笔记还没有写下正文。</p>');
    return sections.join("");
  }

  function bindHighlightActions() {
    document.querySelectorAll("[data-action='copy-highlight']").forEach((button) => {
      button.addEventListener("click", () => {
        const highlight = state.profile.highlights.find((entry) => String(entry.id) === String(button.dataset.highlightId));
        if (!highlight) return;
        copyText(highlight.quote);
      });
    });

    document.querySelectorAll("[data-action='delete-highlight']").forEach((button) => {
      button.addEventListener("click", () => {
        if (!confirm("删除这条摘录？")) return;
        core.removeHighlight(state.profile, button.dataset.highlightId);
        persistProfile();
        renderAll();
        toast("摘录已删除");
      });
    });
  }

  function bindInsightActions() {
    document.querySelectorAll("[data-action='focus-notes']").forEach((button) => {
      button.addEventListener("click", () => openNotesHome());
    });
  }

  function toggleStateField(field, id) {
    const item = payload.items.find((entry) => String(entry.id) === String(id));
    if (!item) return;

    if (field === "favorites") {
      state.profile.favorites = core.toggleArticleState(state.profile.favorites, item);
      toast(core.isFavorite(item, state.profile) ? "已收藏" : "已取消收藏");
    } else if (field === "later") {
      state.profile.later = core.toggleArticleState(state.profile.later, item);
      toast(core.isLater(item, state.profile) ? "已加入稍后读" : "已移出稍后读");
    } else if (field === "read") {
      state.profile.read = core.toggleArticleState(state.profile.read, item);
      toast(core.isRead(item, state.profile) ? "已标记为已读" : "已标记为未读");
    }

    persistProfile();
    renderAll();
  }

  function markItemRead(id) {
    const item = payload.items.find((entry) => String(entry.id) === String(id));
    if (!item) return;
    state.profile.read = core.addArticleState(state.profile.read, item);
    persistProfile();
  }

  function fillClipFormFromArticle(item) {
    if (!item) return;
    state.profile.clipDraft = {
      ...emptyClipDraft(),
      title: item.title || "",
      sourceUrl: item.sourceUrl || "",
      sourceName: item.sourceName || "",
      content: [item.summary, item.article].filter(Boolean).join("\n\n"),
      tags: [item.tag, item.deck].filter(Boolean).join(", "),
      aiSummary: "",
    };
    persistProfile(false);
    const titleField = document.getElementById("clip-title");
    const sourceField = document.getElementById("clip-source");
    const sourceNameField = document.getElementById("clip-source-name");
    const contentField = document.getElementById("clip-content");
    const tagsField = document.getElementById("clip-tags");
    if (!titleField || !sourceField || !sourceNameField || !contentField || !tagsField) {
      openNotesHome();
      return;
    }
    titleField.value = item.title || "";
    sourceField.value = item.sourceUrl || "";
    sourceNameField.value = item.sourceName || "";
    contentField.value = [item.summary, item.article].filter(Boolean).join("\n\n");
    tagsField.value = [item.tag, item.deck].filter(Boolean).join(", ");
    toast("已把文章带入剪藏");
    document.getElementById("notes")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function persistProfile(save = true) {
    state.profile.preferences.activeView = state.activeView;
    state.profile.preferences.query = state.query;
    state.profile.preferences.sort = state.sort;
    state.profile.preferences.onlyUnread = state.onlyUnread;
    state.profile = core.normalizeSyncedProfile(state.profile, state.email);
    core.canonicalizeProfileState(state.profile, payload.items);
    if (save) {
      core.saveState({ email: state.email, profile: state.profile });
    } else {
      core.saveProfile(state.email, state.profile);
    }
    void pushCloudProfileSilently();
    hydrateIdentity(state);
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
      state.syncStatus = "connected";
    } catch (error) {
      state.syncStatus = "error";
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
      renderAll();
      state.syncStatus = "connected";
    } catch (error) {
      if (Number(error?.status || 0) === 401) {
        core.clearCloudSession();
        state.cloudSession = null;
        state.syncStatus = "error";
        hydrateIdentity(state);
        return;
      }
      state.syncStatus = "error";
      hydrateIdentity(state);
    }
  }

  async function promptLogout() {
    if (!state.cloudSession?.token) return;
    const confirmed = window.confirm(`退出 ${state.profile.name || "当前账号"} 的登录状态？`);
    if (!confirmed) return;
    try {
      await core.logoutAccount(state.cloudSession);
    } catch {
      // Local logout should still succeed even if the server token cannot be revoked.
    }
    core.clearCloudSession();
    state.cloudSession = null;
    state.syncStatus = "local";
    hydrateIdentity(state);
    toast("已退出登录");
  }

  function scrollToStream() {
    document.querySelector(".panel-stream")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function emptyClipDraft() {
    return {
      title: "",
      sourceUrl: "",
      sourceName: "",
      content: "",
      tags: "",
      aiSummary: "",
    };
  }

  function getClipFormFields() {
    return {
      title: document.getElementById("clip-title"),
      source: document.getElementById("clip-source"),
      content: document.getElementById("clip-content"),
      tags: document.getElementById("clip-tags"),
      sourceName: document.getElementById("clip-source-name"),
    };
  }

  function writeClipDraftToFields(fields, draft) {
    if (!fields?.title || !fields?.source || !fields?.content || !fields?.tags || !fields?.sourceName) return;
    const nextDraft = draft && typeof draft === "object" ? draft : {};
    fields.title.value = nextDraft.title || "";
    fields.source.value = nextDraft.sourceUrl || "";
    fields.content.value = nextDraft.content || "";
    fields.tags.value = nextDraft.tags || "";
    fields.sourceName.value = nextDraft.sourceName || "";
  }

  function buildAuthHref() {
    const returnTo = normalizeReturnHref(window.location.pathname + window.location.search + window.location.hash);
    return `./index.html?auth=1&return=${encodeURIComponent(returnTo)}`;
  }

  function resolveAuthReturnTo() {
    return normalizeReturnHref(searchParams.get("return") || "./index.html");
  }

  function normalizeReturnHref(value) {
    const fallback = "./index.html";
    const raw = String(value || "").trim();
    if (!raw) return fallback;
    if (/^(https?:)?\/\//i.test(raw)) return raw;
    if (raw.startsWith("./") || raw.startsWith("../") || raw.startsWith("/")) return raw;
    return fallback;
  }

  function uniqueTags(items) {
    return core.uniqueStrings(items.map((item) => item.tag).filter(Boolean));
  }

  function emptyState(message) {
    return `<div class="empty-state">${escapeHtml(message)}</div>`;
  }

  function truncateText(value, maxLength) {
    const text = String(value || "").replace(/\s+/g, " ").trim();
    if (!text || text.length <= maxLength) return text;
    return `${text.slice(0, Math.max(0, maxLength - 1)).trimEnd()}…`;
  }

  function emptyMessageForView(view) {
    if (view === "news") return "当前新闻源还没有同步到真实新闻内容。恢复抓取后，这一页会直接变成新闻列表。";
    if (view === "ai") return "当前 AI 栏目没有匹配内容。";
    return "没有匹配当前条件的内容。";
  }

  async function requestClipExtraction(rawInput) {
    const apiBase = core.resolveApiBase();
    const response = await fetch(`${apiBase}/api/extract-article`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        input: String(rawInput || "").trim(),
        url: String(rawInput || "").trim(),
      }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(data.error || data.message || `HTTP ${response.status}`);
      error.status = response.status;
      throw error;
    }
    return data;
  }

  async function requestClipAiDraft(payload) {
    const apiBase = core.resolveApiBase();
    const response = await fetch(`${apiBase}/api/clip-ai-draft`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(data.error || data.message || `HTTP ${response.status}`);
      error.status = response.status;
      throw error;
    }
    return data;
  }

  function isMediaTranscriptionNetworkError(error) {
    if (!error || error.status) return false;
    const message = String(error.message || error || "").trim();
    return (
      error instanceof TypeError ||
      /load failed|failed to fetch|networkerror|network request failed|fetch failed/i.test(message)
    );
  }

  function normalizeMediaTranscriptionError(error) {
    if (error instanceof Error && !isMediaTranscriptionNetworkError(error)) {
      return error;
    }
    if (!isMediaTranscriptionNetworkError(error)) {
      return new Error(String(error || "音频/视频转写失败"));
    }
    const normalized = new Error("网络连接失败，上传转写服务暂时不可达，请刷新页面后重试");
    normalized.cause = error;
    return normalized;
  }

  async function submitMediaTranscription(apiBase, file, session) {
    const form = new FormData();
    form.set("file", file, file.name || "media");
    const response = await fetch(`${apiBase}/api/transcribe-media`, {
      method: "POST",
      headers: session?.token ? { Authorization: `Bearer ${session.token}` } : {},
      body: form,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(data.error || data.message || `HTTP ${response.status}`);
      error.status = response.status;
      throw error;
    }
    return data;
  }

  async function requestMediaTranscription(file, session) {
    const primaryApiBase = core.resolveApiBase(session?.apiBase);
    try {
      return await submitMediaTranscription(primaryApiBase, file, session);
    } catch (error) {
      const fallbackApiBase = core.resolveApiBase();
      if (isMediaTranscriptionNetworkError(error) && fallbackApiBase && fallbackApiBase !== primaryApiBase) {
        try {
          return await submitMediaTranscription(fallbackApiBase, file, session);
        } catch (fallbackError) {
          throw normalizeMediaTranscriptionError(fallbackError);
        }
      }
      throw normalizeMediaTranscriptionError(error);
    }
  }

  function readClipDraftFromForm() {
    return {
      title: String(document.getElementById("clip-title")?.value || "").trim(),
      sourceUrl: String(document.getElementById("clip-source")?.value || "").trim(),
      sourceName: String(document.getElementById("clip-source-name")?.value || "").trim(),
      content: String(document.getElementById("clip-content")?.value || "").trim(),
      tags: String(document.getElementById("clip-tags")?.value || "").trim(),
      aiSummary: String(state.profile.clipDraft?.aiSummary || "").trim(),
    };
  }

  function applyExtractedClipToForm(data, options = {}) {
    const preserveTitle = Boolean(options.preserveTitle);
    const fields = getClipFormFields();
    const currentDraft = {
      ...emptyClipDraft(),
      ...(state.profile.clipDraft || {}),
      ...(fields.title ? readClipDraftFromForm() : {}),
    };
    const nextTitle = String(data?.title || "").trim();
    const nextSourceUrl = String(data?.sourceUrl || data?.url || currentDraft.sourceUrl || "").trim();
    const nextSourceName = String(data?.sourceName || data?.creatorName || "").trim();
    const nextContent = String(data?.content || data?.article || data?.transcript || "").trim();
    const existingTitle = String(currentDraft.title || "").trim();
    const existingTags = String(currentDraft.tags || "").trim();
    const mediaTag =
      data?.mediaType === "douyin-video"
        ? "抖音视频"
        : data?.mediaType === "bilibili-video"
          ? "B站视频"
          : data?.mediaType === "video-upload"
            ? "视频转写"
            : data?.mediaType === "audio-upload"
            ? "录音转写"
              : "";

    state.profile.clipDraft = {
      ...emptyClipDraft(),
      ...currentDraft,
      title: !preserveTitle || !existingTitle ? (nextTitle || existingTitle) : existingTitle,
      sourceUrl: nextSourceUrl || currentDraft.sourceUrl || "",
      sourceName: nextSourceName || currentDraft.sourceName || "",
      content: nextContent || currentDraft.content || "",
      tags: !existingTags && mediaTag ? mediaTag : existingTags,
      aiSummary: "",
    };
    persistProfile(false);
    writeClipDraftToFields(fields, state.profile.clipDraft);
  }

  function applyClipAiDraft(result) {
    if (result?.extractedData) {
      applyExtractedClipToForm(result.extractedData, { preserveTitle: false });
    }
    const nextTags = Array.isArray(result?.tags)
      ? result.tags.map((entry) => String(entry || "").trim()).filter(Boolean).join(", ")
      : String(result?.tags || "").trim();
    const draft = {
      ...emptyClipDraft(),
      ...(state.profile.clipDraft || {}),
      ...readClipDraftFromForm(),
    };
    state.profile.clipDraft = {
      ...emptyClipDraft(),
      ...draft,
      title: String(result?.title || draft.title || "").trim(),
      tags: nextTags || draft.tags || "",
      aiSummary: String(result?.summary || "").trim(),
      content: String(result?.processedContent || draft.content || "").trim(),
    };
    persistProfile(false);
    writeClipDraftToFields(getClipFormFields(), state.profile.clipDraft);
  }

  async function runClipAIDraftGeneration(currentDraft, progress) {
    const draft = {
      ...emptyClipDraft(),
      ...(currentDraft || {}),
    };
    let extractedData = null;
    let sourceDraft = { ...draft };

    if (!String(sourceDraft.content || "").trim() && String(sourceDraft.sourceUrl || "").trim()) {
      progress.advance(0, "正在识别并提取链接正文");
      extractedData = await requestClipExtraction(sourceDraft.sourceUrl);
      progress.advance(1, /^(douyin|bilibili)-video$/i.test(String(extractedData?.mediaType || "")) ? "视频内容已提取，正在整理标题和标签" : "正文已提取，正在整理标题和标签");
      sourceDraft = {
        ...sourceDraft,
        title: String(extractedData?.title || sourceDraft.title || "").trim(),
        sourceUrl: String(extractedData?.sourceUrl || sourceDraft.sourceUrl || "").trim(),
        sourceName: String(extractedData?.sourceName || sourceDraft.sourceName || "").trim(),
        content: String(extractedData?.content || extractedData?.article || extractedData?.transcript || sourceDraft.content || "").trim(),
      };
    } else {
      progress.advance(1, "AI 正在整理标题和标签");
    }

    const generated = await requestClipAiDraft({
      title: sourceDraft.title,
      sourceUrl: sourceDraft.sourceUrl,
      sourceName: sourceDraft.sourceName,
      content: sourceDraft.content,
    });
    progress.advance(2, "AI 正在生成概括");

    return {
      extractedData,
      title: String(generated?.title || sourceDraft.title || "").trim(),
      tags: Array.isArray(generated?.tags) ? generated.tags : String(generated?.tags || "").split(/[,，]/).map((entry) => entry.trim()).filter(Boolean),
      summary: String(generated?.summary || "").trim(),
    };
  }

  function beginClipAIGenerationProgress(rawInput, needsExtraction) {
    clipExtractionRunId += 1;
    const runId = clipExtractionRunId;
    const progressRoot = document.getElementById("clip-progress");
    const titleNode = document.getElementById("clip-progress-title");
    const copyNode = document.getElementById("clip-progress-copy");
    const percentNode = document.getElementById("clip-progress-percent");
    const fillNode = document.getElementById("clip-progress-fill");
    const stepsNode = document.getElementById("clip-progress-steps");
    if (!progressRoot || !titleNode || !copyNode || !percentNode || !fillNode || !stepsNode) {
      return { advance() {}, complete() {}, fail() {} };
    }

    const kind = inferClipExtractionKind(rawInput);
    const stages = needsExtraction
      ? (kind === "douyin"
          ? ["识别抖音分享链接", "正在下载并整理字幕", "AI 正在生成标题和概括", "正在写入表单"]
          : kind === "bilibili"
            ? ["识别 B 站分享链接", "正在下载字幕或视频", "AI 正在生成标题和概括", "正在写入表单"]
          : ["识别链接与提取正文", "正在整理来源信息", "AI 正在生成标题和概括", "正在写入表单"])
      : ["读取当前正文", "AI 正在整理标题和标签", "AI 正在生成概括", "正在写入表单"];
    let activeIndex = 0;

    const render = (status = "running", detail = "") => {
      if (runId !== clipExtractionRunId) return;
      const safeIndex = Math.max(0, Math.min(activeIndex, stages.length - 1));
      const percent = status === "done" ? 100 : status === "error" ? Math.max(18, (safeIndex / Math.max(1, stages.length - 1)) * 100) : ((safeIndex + 1) / stages.length) * 100;
      progressRoot.hidden = false;
      progressRoot.dataset.status = status;
      titleNode.textContent = status === "error" ? "AI 整理失败" : status === "done" ? "AI 整理完成" : "AI 正在整理剪藏";
      copyNode.textContent = detail || stages[safeIndex];
      percentNode.textContent = `${Math.round(percent)}%`;
      fillNode.style.width = `${percent}%`;
      stepsNode.innerHTML = stages
        .map((label, index) => {
          const stateLabel =
            status === "error" && index === safeIndex
              ? "is-error"
              : index < safeIndex || (status === "done" && index <= safeIndex)
                ? "is-done"
                : index === safeIndex
                  ? "is-active"
                  : "is-wait";
          return `<span class="clip-step ${stateLabel}">${escapeHtml(label)}</span>`;
        })
        .join("");
    };

    render();

    return {
      advance(index, detail = "") {
        if (runId !== clipExtractionRunId) return;
        activeIndex = Math.max(0, Math.min(Number(index) || 0, stages.length - 1));
        render("running", detail);
      },
      complete(message = "AI 已经写入表单") {
        if (runId !== clipExtractionRunId) return;
        activeIndex = stages.length - 1;
        render("done", message);
        window.setTimeout(() => {
          if (runId !== clipExtractionRunId) return;
          progressRoot.hidden = true;
        }, 1800);
      },
      fail(message = "请稍后再试") {
        if (runId !== clipExtractionRunId) return;
        render("error", `当前停在：${stages[Math.max(0, Math.min(activeIndex, stages.length - 1))]}。${message}`);
      },
    };
  }

  function beginClipUploadProgress(file) {
    clipExtractionRunId += 1;
    const runId = clipExtractionRunId;
    const progressRoot = document.getElementById("clip-progress");
    const titleNode = document.getElementById("clip-progress-title");
    const copyNode = document.getElementById("clip-progress-copy");
    const percentNode = document.getElementById("clip-progress-percent");
    const fillNode = document.getElementById("clip-progress-fill");
    const stepsNode = document.getElementById("clip-progress-steps");
    if (!progressRoot || !titleNode || !copyNode || !percentNode || !fillNode || !stepsNode) {
      return { complete() {}, fail() {} };
    }

    const name = String(file?.name || "媒体文件").trim();
    const isVideo = /^video\//i.test(String(file?.type || "")) || /\.(mp4|mov|m4v|webm|mkv|avi)$/i.test(name);
    const stages = ["校验上传文件", "正在上传到转写服务", isVideo ? "正在转写视频内容" : "正在转写录音内容", "正在写入表单"];
    let stageIndex = 0;
    let percent = 10;
    const timer = window.setInterval(() => {
      if (runId !== clipExtractionRunId) {
        window.clearInterval(timer);
        return;
      }
      if (stageIndex < stages.length - 1) stageIndex += 1;
      percent = Math.min(86, percent + 24);
      render();
    }, 1600);

    function render(status = "running", detail = "") {
      if (runId !== clipExtractionRunId) return;
      progressRoot.hidden = false;
      progressRoot.dataset.status = status;
      titleNode.textContent = status === "error" ? "上传转写失败" : status === "done" ? "上传转写完成" : "正在上传并转写";
      copyNode.textContent = detail || stages[Math.min(stageIndex, stages.length - 1)];
      percentNode.textContent = `${Math.max(0, Math.min(100, Math.round(percent)))}%`;
      fillNode.style.width = `${Math.max(0, Math.min(100, percent))}%`;
      stepsNode.innerHTML = stages
        .map((label, index) => {
          const stateLabel =
            status === "error" && index === stageIndex
              ? "is-error"
              : index < stageIndex || (status === "done" && index <= stageIndex)
                ? "is-done"
                : index === stageIndex
                  ? "is-active"
                  : "is-wait";
          return `<span class="clip-step ${stateLabel}">${escapeHtml(label)}</span>`;
        })
        .join("");
    }

    render("running", `正在准备 ${name}`);

    return {
      complete(message = "内容已经写入表单") {
        if (runId !== clipExtractionRunId) return;
        window.clearInterval(timer);
        stageIndex = stages.length - 1;
        percent = 100;
        render("done", message);
        window.setTimeout(() => {
          if (runId !== clipExtractionRunId) return;
          progressRoot.hidden = true;
        }, 1800);
      },
      fail(message = "请稍后再试") {
        if (runId !== clipExtractionRunId) return;
        window.clearInterval(timer);
        percent = Math.max(percent, 18);
        render("error", `当前停在：${stages[Math.min(stageIndex, stages.length - 1)]}。${message}`);
      },
    };
  }

  function statCard(label, value) {
    return `
      <div class="stat-card">
        <span>${escapeHtml(label)}</span>
        <strong>${escapeHtml(value)}</strong>
      </div>
    `;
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

  function beginClipExtractionProgress(rawInput) {
    clipExtractionRunId += 1;
    const runId = clipExtractionRunId;
    const progressRoot = document.getElementById("clip-progress");
    const titleNode = document.getElementById("clip-progress-title");
    const copyNode = document.getElementById("clip-progress-copy");
    const percentNode = document.getElementById("clip-progress-percent");
    const fillNode = document.getElementById("clip-progress-fill");
    const stepsNode = document.getElementById("clip-progress-steps");

    if (!progressRoot || !titleNode || !copyNode || !percentNode || !fillNode || !stepsNode) {
      return {
        complete() {},
        fail() {},
      };
    }

    const kind = inferClipExtractionKind(rawInput);
    const stages = extractionStagesForKind(kind);
    let stageIndex = 0;
    let percent = kind === "douyin" || kind === "bilibili" ? 8 : 12;
    let timer = null;

    const render = (status = "running", detail = "") => {
      if (runId !== clipExtractionRunId) return;
      progressRoot.hidden = false;
      progressRoot.dataset.status = status;
      titleNode.textContent = status === "error" ? "提取失败" : status === "done" ? "提取完成" : "正在提取内容";
      copyNode.textContent = detail || stages[Math.min(stageIndex, stages.length - 1)] || "正在处理";
      percentNode.textContent = `${Math.max(0, Math.min(100, Math.round(percent)))}%`;
      fillNode.style.width = `${Math.max(0, Math.min(100, percent))}%`;
      stepsNode.innerHTML = stages
        .map((label, index) => {
          const stateLabel =
            status === "error" && index === stageIndex
              ? "is-error"
              : index < stageIndex || (status === "done" && index <= stageIndex)
                ? "is-done"
                : index === stageIndex
                  ? "is-active"
                  : "is-wait";
          return `<span class="clip-step ${stateLabel}">${escapeHtml(label)}</span>`;
        })
        .join("");
    };

    render();

    timer = window.setInterval(() => {
      if (runId !== clipExtractionRunId) {
        window.clearInterval(timer);
        return;
      }
      if (stageIndex < stages.length - 1) {
        stageIndex += 1;
      }
      percent = Math.min(88, percent + ((kind === "douyin" || kind === "bilibili") ? 22 : 28));
      render();
    }, (kind === "douyin" || kind === "bilibili") ? 1800 : 1400);

    return {
      complete(message) {
        if (runId !== clipExtractionRunId) return;
        window.clearInterval(timer);
        stageIndex = stages.length - 1;
        percent = 100;
        render("done", message || "内容已经写入表单");
        window.setTimeout(() => {
          if (runId !== clipExtractionRunId) return;
          progressRoot.hidden = true;
        }, 1800);
      },
      fail(message) {
        if (runId !== clipExtractionRunId) return;
        window.clearInterval(timer);
        percent = Math.max(percent, 18);
        render("error", `当前停在：${stages[Math.min(stageIndex, stages.length - 1)]}。${message || "请稍后再试"}`);
      },
    };
  }

  function inferClipExtractionKind(rawInput) {
    const text = String(rawInput || "").trim().toLowerCase();
    if (/v\.douyin\.com|douyin\.com\/(?:video|note)|iesdouyin\.com/.test(text)) return "douyin";
    if (/bilibili\.com\/video|b23\.tv\/|bv[a-z0-9]{10,}/.test(text)) return "bilibili";
    if (/mp\.weixin\.qq\.com/.test(text)) return "wechat";
    return "web";
  }

  function extractionStagesForKind(kind) {
    if (kind === "douyin") {
      return ["识别抖音分享链接", "正在下载视频", "正在转写字幕", "正在写入表单"];
    }
    if (kind === "bilibili") {
      return ["识别 B 站分享链接", "正在下载字幕或视频", "正在整理视频文本", "正在写入表单"];
    }
    if (kind === "wechat") {
      return ["识别公众号链接", "正在下载文章正文", "正在整理正文", "正在写入表单"];
    }
    return ["识别网页链接", "正在提取正文", "正在整理内容", "正在写入表单"];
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

  function resolveInitialView(fallback) {
    if (pageMode === "home") return "all";
    const query = new URLSearchParams(window.location.search);
    const view = String(query.get("view") || "").trim();
    return core.DEFAULT_FEEDS.includes(view) ? view : fallback;
  }

  function goToView(view) {
    const nextView = core.DEFAULT_FEEDS.includes(view) ? view : "all";
    state.activeView = nextView;
    state.profile.preferences.activeView = nextView;
    persistProfile(false);
    window.location.assign(buildViewHref(nextView));
  }

  function railLabel(view) {
    if (view === "all") return "首页";
    return core.SECTION_LABELS[view] || view;
  }

  function buildViewHref(view) {
    const safeView = core.DEFAULT_FEEDS.includes(view) ? view : "all";
    if (safeView === "all") return "./index.html";
    const target = new URL("./section.html", window.location.href);
    target.searchParams.set("view", safeView);
    return target.toString();
  }

  function matchesView(item, view) {
    const kind = String(item?.kind || item?.feedKey || "").trim();
    const text = `${item?.tag || ""} ${item?.deck || ""} ${item?.title || ""} ${item?.sourceName || ""}`.toLowerCase();
    if (view === "ai") {
      return kind === "ai" || /ai|模型|代理|代码|开发|chatgpt|openai|anthropic|cursor|codex/.test(text);
    }
    if (view === "news") {
      const byKind = ["news", "worldChina", "trending", "businessTech", "creatorIntel"].includes(kind);
      const byText = !matchesView(item, "ai")
        && kind !== "knowledge"
        && kind !== "insights"
        && /新闻|世界|中国|热搜|商业|科技|创作者|趋势|world|china|news|market|policy/.test(text);
      return byKind || byText;
    }
    return false;
  }

  function renderCompactHighlight(highlight) {
    return `
      <article class="highlight-item" data-highlight-id="${escapeAttr(highlight.id)}">
        <blockquote class="highlight-item-quote">“${escapeHtml(highlight.quote)}”</blockquote>
        <div class="highlight-item-meta">
          <span>${escapeHtml(highlight.articleTitle || "未标注文章")}</span>
          ${highlight.sourceName ? `<span>${escapeHtml(highlight.sourceName)}</span>` : ""}
        </div>
        <div class="headline-actions">
          <button class="text-action" type="button" data-action="copy-highlight" data-highlight-id="${escapeAttr(highlight.id)}">复制</button>
          <button class="text-action" type="button" data-action="delete-highlight" data-highlight-id="${escapeAttr(highlight.id)}">删除</button>
        </div>
      </article>
    `;
  }

  function openNotesHome() {
    window.location.assign("./section.html?view=knowledge&compose=1");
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

  function escapeHtml(value) {
    return core.escapeHtml(value);
  }

  function escapeAttr(value) {
    return core.escapeAttr(value);
  }
})();
