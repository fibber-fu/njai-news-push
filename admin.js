(function bootstrapAdminPortal() {
  const core = window.PortalCore;
  const root = document.getElementById("admin-root");
  const toastRoot = document.getElementById("toast-root");
  const apiBase = core.resolveApiBase();
  const state = {
    session: core.loadCloudSession(),
    users: [],
    externalTokens: [],
    latestIssuedToken: null,
    loading: false,
    error: "",
  };

  if (!root) return;

  root.innerHTML = renderShell();
  bindActions();
  if (state.session?.token) {
    void loadUsers();
  } else {
    render();
  }

  function renderShell() {
    return `
      <div class="admin-shell-inner">
        <header class="admin-header panel">
          <div>
            <p class="brand-kicker">NEURAL JUNCTION ADMIN</p>
            <h1>用户管理</h1>
            <p class="admin-subtitle">在这里管理已注册用户，以及给外部 agent 发放内容提取 API Token。</p>
          </div>
          <div class="admin-header-actions">
            <a class="chip-button" href="https://njai.tech">返回主站</a>
            <button class="chip-button" type="button" data-action="logout-admin">退出登录</button>
          </div>
        </header>
        <section id="admin-content"></section>
      </div>
    `;
  }

  function render() {
    const container = document.getElementById("admin-content");
    if (!container) return;
    if (!state.session?.token) {
      container.innerHTML = `
        <section class="panel admin-auth-panel">
          <div class="section-head">
            <div>
              <h2>管理员登录</h2>
              <p>使用有管理权限的账号登录后，才能查看和修改用户列表。</p>
            </div>
          </div>
          <form class="admin-auth-form" id="admin-login-form">
            <label class="input-group">
              <span class="field-label">邮箱或名字</span>
              <input id="admin-account" type="text" placeholder="mail@bndsfbr.top" />
            </label>
            <label class="input-group">
              <span class="field-label">密码</span>
              <input id="admin-password" type="password" placeholder="输入密码" />
            </label>
            <div class="clip-actions">
              <button class="primary-button" type="submit">登录后台</button>
            </div>
          </form>
        </section>
      `;
      bindLoginForm();
      return;
    }

    container.innerHTML = `
      <section class="panel admin-create-panel">
        <div class="section-head">
          <div>
            <h2>新增用户</h2>
            <p>直接创建可登录账号，不需要走验证码流程。</p>
          </div>
        </div>
        <form class="admin-create-form" id="admin-create-form">
          <label class="input-group">
            <span class="field-label">名字</span>
            <input id="create-name" type="text" placeholder="新用户名字" />
          </label>
          <label class="input-group">
            <span class="field-label">邮箱</span>
            <input id="create-email" type="email" placeholder="user@example.com" />
          </label>
          <label class="input-group">
            <span class="field-label">密码</span>
            <input id="create-password" type="password" placeholder="至少 6 位" />
          </label>
          <div class="clip-actions">
            <button class="primary-button" type="submit">创建用户</button>
          </div>
        </form>
      </section>

      <section class="panel admin-users-panel">
        <div class="section-head section-head-split">
          <div>
            <h2>已注册用户</h2>
            <p>${state.loading ? "正在刷新用户列表..." : `当前共 ${state.users.length} 个用户。`}</p>
          </div>
          <div class="section-head-metrics">
            <button class="secondary-button" type="button" data-action="refresh-users">刷新列表</button>
          </div>
        </div>
        <div class="admin-user-list">
          ${state.users.length ? state.users.map(renderUserCard).join("") : `<div class="empty-state">${escapeHtml(state.error || "当前没有可显示的用户。")}</div>`}
        </div>
      </section>

      <section class="panel admin-tokens-panel">
        <div class="section-head section-head-split">
          <div>
            <h2>外部 API Token</h2>
            <p>给 Codex、OpenClaw 等外部 agent 发放 Bearer Token，用于调用公众号 / 抖音 / B站提取和音视频转写接口。</p>
          </div>
          <div class="section-head-metrics">
            <button class="secondary-button" type="button" data-action="refresh-tokens">刷新 Token</button>
          </div>
        </div>
        <form class="admin-create-form" id="admin-token-form">
          <label class="input-group">
            <span class="field-label">Token 名称</span>
            <input id="create-token-name" type="text" placeholder="例如：codex-extractor" />
          </label>
          <div class="clip-actions">
            <button class="primary-button" type="submit">创建 Token</button>
          </div>
        </form>
        ${state.latestIssuedToken ? `
          <div class="admin-token-reveal">
            <strong>新 Token 只会显示这一次</strong>
            <p>${escapeHtml(state.latestIssuedToken.name)} · 权限：${escapeHtml(state.latestIssuedToken.scopes.join(", "))}</p>
            <div class="admin-token-secret">${escapeHtml(state.latestIssuedToken.token)}</div>
            <div class="admin-user-actions">
              <button class="secondary-button" type="button" data-action="copy-issued-token">复制这个 Token</button>
            </div>
          </div>
        ` : ""}
        <div class="admin-token-list">
          ${state.externalTokens.length ? state.externalTokens.map(renderExternalTokenCard).join("") : `<div class="empty-state">当前还没有外部 API Token。</div>`}
        </div>
      </section>
    `;

    bindCreateForm();
    bindTokenForm();
    bindUserCards();
  }

  function renderUserCard(user) {
    return `
      <article class="admin-user-card" data-user-email="${escapeAttr(user.email)}">
        <div class="admin-user-head">
          <div>
            <h3>${escapeHtml(user.name || user.email)}</h3>
            <p>${escapeHtml(user.email)}</p>
          </div>
          <div class="admin-user-meta">
            <span class="metric-pill">创建 ${escapeHtml(shortDate(user.createdAt))}</span>
            <span class="metric-pill">更新 ${escapeHtml(shortDate(user.updatedAt))}</span>
          </div>
        </div>
        <div class="admin-user-grid">
          <label class="input-group">
            <span class="field-label">名字</span>
            <input type="text" data-field="name" value="${escapeAttr(user.name || "")}" />
          </label>
          <label class="input-group">
            <span class="field-label">新密码</span>
            <input type="password" data-field="password" placeholder="留空则不修改密码" />
          </label>
        </div>
        <div class="admin-user-actions">
          <button class="secondary-button" type="button" data-action="save-user" data-email="${escapeAttr(user.email)}">保存修改</button>
          <button class="secondary-button admin-danger-button" type="button" data-action="delete-user" data-email="${escapeAttr(user.email)}">删除用户</button>
        </div>
      </article>
    `;
  }

  function renderExternalTokenCard(token) {
    return `
      <article class="admin-user-card admin-token-card" data-token-hash="${escapeAttr(token.tokenHash)}">
        <div class="admin-user-head">
          <div>
            <h3>${escapeHtml(token.name || token.tokenPrefix)}</h3>
            <p>${escapeHtml(token.tokenPrefix)} · ${escapeHtml((token.scopes || []).join(", "))}</p>
          </div>
          <div class="admin-user-meta">
            <span class="metric-pill">创建 ${escapeHtml(shortDate(token.createdAt))}</span>
            <span class="metric-pill">${escapeHtml(token.lastUsedAt ? `最近使用 ${shortDate(token.lastUsedAt)}` : "尚未使用")}</span>
          </div>
        </div>
        <div class="admin-token-help">
          <code>POST https://api.njai.tech/api/external/extract-article</code>
          <code>POST https://api.njai.tech/api/external/transcribe-media</code>
        </div>
        <div class="admin-user-actions">
          <button class="secondary-button admin-danger-button" type="button" data-action="delete-token" data-token-hash="${escapeAttr(token.tokenHash)}">删除 Token</button>
        </div>
      </article>
    `;
  }

  function bindActions() {
    root.addEventListener("click", (event) => {
      const target = event.target.closest("[data-action]");
      if (!target) return;
      const action = target.getAttribute("data-action");
      if (action === "logout-admin") {
        void logout();
        return;
      }
      if (action === "refresh-users") {
        void loadUsers();
        return;
      }
      if (action === "refresh-tokens") {
        void loadUsers();
        return;
      }
      if (action === "save-user") {
        void saveUser(target);
        return;
      }
      if (action === "delete-user") {
        void deleteUser(target);
        return;
      }
      if (action === "delete-token") {
        void deleteToken(target);
        return;
      }
      if (action === "copy-issued-token") {
        void copyIssuedToken();
      }
    });
  }

  function bindLoginForm() {
    const form = document.getElementById("admin-login-form");
    if (!form) return;
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const account = String(document.getElementById("admin-account")?.value || "").trim();
      const password = String(document.getElementById("admin-password")?.value || "");
      if (!account || !password) {
        toast("请输入账号和密码");
        return;
      }
      try {
        const result = await core.loginAccount({ account, password, apiBase });
        state.session = {
          token: result.token,
          email: result.email,
          apiBase,
        };
        core.saveCloudSession(state.session);
        await loadUsers();
        toast("管理员登录成功");
      } catch (error) {
        toast(`登录失败：${error.message || error}`);
      }
    });
  }

  function bindCreateForm() {
    const form = document.getElementById("admin-create-form");
    if (!form) return;
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const name = String(document.getElementById("create-name")?.value || "").trim();
      const email = String(document.getElementById("create-email")?.value || "").trim();
      const password = String(document.getElementById("create-password")?.value || "");
      if (!name || !email || !password) {
        toast("名字、邮箱和密码都要填写");
        return;
      }
      try {
        await apiJson("/api/admin/users", {
          method: "POST",
          body: { name, email, password },
        });
        form.reset();
        await loadUsers();
        toast("新用户已创建");
      } catch (error) {
        toast(`创建失败：${error.message || error}`);
      }
    });
  }

  function bindTokenForm() {
    const form = document.getElementById("admin-token-form");
    if (!form) return;
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const name = String(document.getElementById("create-token-name")?.value || "").trim();
      if (!name) {
        toast("先填写 Token 名称");
        return;
      }
      try {
        const result = await apiJson("/api/admin/external-tokens", {
          method: "POST",
          body: { name, scopes: ["extract", "transcribe"] },
        });
        state.latestIssuedToken = result.token || null;
        form.reset();
        await loadUsers();
        toast("外部 API Token 已创建");
      } catch (error) {
        toast(`创建 Token 失败：${error.message || error}`);
      }
    });
  }

  function bindUserCards() {
    // delegated
  }

  async function saveUser(button) {
    const card = button.closest("[data-user-email]");
    if (!card) return;
    const email = String(button.dataset.email || "").trim();
    const name = String(card.querySelector('[data-field="name"]')?.value || "").trim();
    const password = String(card.querySelector('[data-field="password"]')?.value || "");
    if (!name && !password) {
      toast("至少修改名字或密码其中一项");
      return;
    }
    button.disabled = true;
    button.textContent = "保存中...";
    try {
      await apiJson("/api/admin/users", {
        method: "PATCH",
        body: { email, name, password },
      });
      await loadUsers();
      toast("用户信息已更新");
    } catch (error) {
      toast(`更新失败：${error.message || error}`);
    } finally {
      button.disabled = false;
      button.textContent = "保存修改";
    }
  }

  async function deleteUser(button) {
    const email = String(button.dataset.email || "").trim();
    if (!email) return;
    if (!window.confirm(`删除 ${email} 这个用户？`)) return;
    button.disabled = true;
    button.textContent = "删除中...";
    try {
      await apiJson(`/api/admin/users?email=${encodeURIComponent(email)}`, {
        method: "DELETE",
      });
      await loadUsers();
      toast("用户已删除");
    } catch (error) {
      toast(`删除失败：${error.message || error}`);
    } finally {
      button.disabled = false;
      button.textContent = "删除用户";
    }
  }

  async function deleteToken(button) {
    const tokenHash = String(button.dataset.tokenHash || "").trim();
    if (!tokenHash) return;
    if (!window.confirm("删除这个外部 API Token？")) return;
    button.disabled = true;
    button.textContent = "删除中...";
    try {
      await apiJson(`/api/admin/external-tokens?tokenHash=${encodeURIComponent(tokenHash)}`, {
        method: "DELETE",
      });
      await loadUsers();
      toast("Token 已删除");
    } catch (error) {
      toast(`删除 Token 失败：${error.message || error}`);
    } finally {
      button.disabled = false;
      button.textContent = "删除 Token";
    }
  }

  async function copyIssuedToken() {
    const token = String(state.latestIssuedToken?.token || "").trim();
    if (!token) {
      toast("当前没有可复制的新 Token");
      return;
    }
    try {
      await navigator.clipboard.writeText(token);
      toast("Token 已复制");
    } catch {
      toast("复制失败，请手动复制");
    }
  }

  async function loadUsers() {
    if (!state.session?.token) {
      render();
      return;
    }
    state.loading = true;
    state.error = "";
    render();
    try {
      const [userResult, tokenResult] = await Promise.all([
        apiJson("/api/admin/users"),
        apiJson("/api/admin/external-tokens"),
      ]);
      state.users = Array.isArray(userResult.users) ? userResult.users : [];
      state.externalTokens = Array.isArray(tokenResult.tokens) ? tokenResult.tokens : [];
      state.loading = false;
      render();
    } catch (error) {
      state.loading = false;
      state.error = error.message || "加载失败";
      if (Number(error.status || 0) === 401 || Number(error.status || 0) === 403) {
        await logout(false);
      } else {
        render();
      }
    }
  }

  async function logout(showToast = true) {
    try {
      if (state.session?.token) {
        await core.logoutAccount(state.session);
      }
    } catch {
      // ignore
    }
    core.clearCloudSession();
    state.session = null;
    state.users = [];
    state.externalTokens = [];
    state.latestIssuedToken = null;
    state.error = "";
    state.loading = false;
    render();
    if (showToast) toast("已退出后台");
  }

  async function apiJson(pathname, options = {}) {
    const response = await fetch(`${apiBase}${pathname}`, {
      method: options.method || "GET",
      headers: {
        "Content-Type": "application/json",
        ...(state.session?.token ? { Authorization: `Bearer ${state.session.token}` } : {}),
      },
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(data.error || data.message || `HTTP ${response.status}`);
      error.status = response.status;
      throw error;
    }
    return data;
  }

  function shortDate(value) {
    const text = String(value || "");
    const match = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match) return `${match[1]}-${match[2]}-${match[3]}`;
    return text || "未标注";
  }

  function toast(message) {
    if (!toastRoot) return;
    const node = document.createElement("div");
    node.className = "toast";
    node.textContent = String(message || "");
    toastRoot.appendChild(node);
    window.setTimeout(() => node.classList.add("is-visible"), 10);
    window.setTimeout(() => {
      node.classList.remove("is-visible");
      window.setTimeout(() => node.remove(), 220);
    }, 2200);
  }

  function escapeHtml(value) {
    return core.escapeHtml ? core.escapeHtml(value) : String(value || "");
  }

  function escapeAttr(value) {
    return core.escapeAttr ? core.escapeAttr(value) : String(value || "");
  }
})();
