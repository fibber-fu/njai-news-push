import crypto from "node:crypto";
import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";

import express from "express";
import multer from "multer";
import nodemailer from "nodemailer";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const app = express();
const upload = multer({
  dest: path.join(os.tmpdir(), "ai-insights-upload"),
  limits: {
    fileSize: 80 * 1024 * 1024,
  },
});
const execFileAsync = promisify(execFile);
const WECHAT_TOOLKIT_DIR = path.join(process.env.HOME || "", ".codex", "skills", "wechat-toolkit");
const WECHAT_DOWNLOADER = path.join(WECHAT_TOOLKIT_DIR, "scripts", "downloader", "download.js");
const DOUYIN_FETCH_SKILL_DIR = path.join(process.env.HOME || "", ".codex", "skills", "douyin-video-fetch");
const DOUYIN_FETCH_SCRIPT = path.join(DOUYIN_FETCH_SKILL_DIR, "scripts", "fetch_video.py");
const BILIBILI_SKILL_DIR = path.resolve(rootDir, "..", "skills", "bilibili-all-in-one");
const BILIBILI_SKILL_ENTRY = path.join(BILIBILI_SKILL_DIR, "main.py");
const YTDLP_BIN = process.env.YTDLP_BIN || path.join(process.env.HOME || "", ".local", "bin", "yt-dlp");
const DOUYIN_CHROME_PROFILE = path.join(process.env.HOME || "", "Library", "Application Support", "Google", "Chrome-Douyin");
const PROFILE_FILES = {
  profile: "profile.json",
  favorites: "favorites.json",
  later: "later.json",
  read: "read.json",
  notes: "notes.json",
  highlights: "highlights.json",
  threads: "threads.json",
  clipDraft: "clip-draft.json",
};

const CONFIG = await loadConfig();
const store = await loadStore(CONFIG.storeFile);
await migrateStoreUsers(store);
const mailer = nodemailer.createTransport({
  host: CONFIG.smtpHost,
  port: CONFIG.smtpPort,
  secure: CONFIG.smtpSecure,
  auth: {
    user: CONFIG.smtpUser,
    pass: CONFIG.smtpPass,
  },
});

async function sendVerificationMail({ email, name = "", scene = "register", code }) {
  await mailer.sendMail({
    from: CONFIG.smtpFrom,
    to: email,
    subject: `Neural Junction ${scene === "register" ? "注册" : "邮箱"}验证码`,
    text: [
      `你好${name ? `，${name}` : ""}：`,
      "",
      `你的 Neural Junction ${scene === "register" ? "注册" : ""}验证码是：${code}`,
      "验证码 10 分钟内有效。",
      "如果这不是你的操作，可以忽略这封邮件。",
    ].join("\n"),
  });
}

app.use(express.json({ limit: "2mb" }));
app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS");
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }
  next();
});

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    smtpUser: CONFIG.smtpUser,
    storeFile: CONFIG.storeFile,
    relayConfigured: Boolean(CONFIG.relaySecret),
  });
});

app.post("/internal/mail/send-code", async (req, res) => {
  try {
    const secret = String(req.headers["x-neural-relay-secret"] || "").trim();
    if (!CONFIG.relaySecret || secret !== CONFIG.relaySecret) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }

    const email = normalizeEmail(req.body?.email);
    const name = String(req.body?.name || "").trim();
    const scene = String(req.body?.scene || "register").trim().toLowerCase();
    const code = String(req.body?.code || "").trim();
    if (!isValidEmail(email) || !code) {
      res.status(400).json({ error: "缺少有效收件地址或验证码" });
      return;
    }

    await sendVerificationMail({ email, name, scene, code });
    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ error: error.message || "邮件发送失败" });
  }
});

app.post("/api/auth/request-code", async (req, res) => {
  try {
    const email = normalizeEmail(req.body?.email);
    const name = String(req.body?.name || "").trim();
    const scene = String(req.body?.scene || "register").trim().toLowerCase();
    if (!isValidEmail(email)) {
      res.status(400).json({ error: "请输入有效邮箱" });
      return;
    }
    if (scene === "register" && store.users[email]?.passwordHash) {
      res.status(400).json({ error: "这个邮箱已经注册过了" });
      return;
    }

    const current = store.codes[email];
    if (current && Date.now() - current.sentAt < 60 * 1000) {
      res.status(429).json({ error: "验证码发送过于频繁，请稍后再试" });
      return;
    }

    const code = String(Math.floor(100000 + Math.random() * 900000));
    store.codes[email] = {
      hash: sha256(code),
      sentAt: Date.now(),
      expiresAt: Date.now() + 10 * 60 * 1000,
      tries: 0,
      name,
      scene,
    };
    await persistStore(CONFIG.storeFile, store);
    try {
      await sendVerificationMail({ email, name, scene, code });
    } catch (error) {
      delete store.codes[email];
      await persistStore(CONFIG.storeFile, store).catch(() => {});
      throw error;
    }

    res.json({ ok: true, expiresInMinutes: 10 });
  } catch (error) {
    res.status(500).json({ error: error.message || "验证码发送失败" });
  }
});

app.post("/api/auth/register", async (req, res) => {
  try {
    const email = normalizeEmail(req.body?.email);
    const code = String(req.body?.code || "").trim();
    const name = String(req.body?.name || "").trim();
    const password = String(req.body?.password || "");

    if (!isValidEmail(email)) {
      throw badRequest("请输入有效邮箱");
    }
    if (!name) {
      throw badRequest("请填写名字");
    }
    if (password.length < 6) {
      throw badRequest("密码至少 6 位");
    }
    if (store.users[email]?.passwordHash) {
      throw badRequest("这个邮箱已经注册过了");
    }

    const nameKey = normalizeNameKey(name);
    if (!nameKey) {
      throw badRequest("名字不能为空");
    }
    const nameOwner = findUserEmailByName(nameKey);
    if (nameOwner && nameOwner !== email) {
      throw badRequest("这个名字已经被占用了");
    }

    consumeCodeRecord(email, code);

    const user = normalizeStoredUser(email, store.users[email] || buildDefaultUser(email));
    user.email = email;
    user.name = name;
    user.nameKey = nameKey;
    user.passwordHash = hashPassword(password);
    user.updatedAt = new Date().toISOString();
    user.verifiedAt = user.verifiedAt || new Date().toISOString();
    store.users[email] = user;
    const profile = await saveUserProfile(email, user, {
      email,
      name,
      avatarSeed: email,
    });

    const token = issueSession(email);
    await persistStore(CONFIG.storeFile, store);

    res.json({
      ok: true,
      token,
      email,
      name: user.name,
      profile,
    });
  } catch (error) {
    await persistStore(CONFIG.storeFile, store).catch(() => {});
    res.status(error.status || 500).json({ error: error.message || "注册失败" });
  }
});

app.post("/api/auth/login", async (req, res) => {
  try {
    const account = String(req.body?.account || "").trim();
    const password = String(req.body?.password || "");
    if (!account) {
      throw badRequest("请输入邮箱或名字");
    }
    if (!password) {
      throw badRequest("请输入密码");
    }

    const matched = findUserByAccount(account);
    if (!matched?.user || !matched.email) {
      throw badRequest("账号或密码错误", 401);
    }
    if (!matched.user.passwordHash) {
      throw badRequest("这个账号还没完成注册", 400);
    }
    if (!verifyPassword(password, matched.user.passwordHash)) {
      throw badRequest("账号或密码错误", 401);
    }

    matched.user.updatedAt = new Date().toISOString();
    store.users[matched.email] = matched.user;
    const token = issueSession(matched.email);
    const profile = await readUserProfile(matched.email, matched.user);
    await persistStore(CONFIG.storeFile, store);

    res.json({
      ok: true,
      token,
      email: matched.email,
      name: matched.user.name,
      profile,
    });
  } catch (error) {
    await persistStore(CONFIG.storeFile, store).catch(() => {});
    res.status(error.status || 500).json({ error: error.message || "登录失败" });
  }
});

app.post("/api/auth/verify-code", async (req, res) => {
  try {
    const email = normalizeEmail(req.body?.email);
    const code = String(req.body?.code || "").trim();
    const name = String(req.body?.name || "").trim();
    consumeCodeRecord(email, code);

    const existingUser = normalizeStoredUser(email, store.users[email] || buildDefaultUser(email));
    existingUser.email = email;
    existingUser.name = name || existingUser.name || email.split("@")[0];
    existingUser.nameKey = normalizeNameKey(existingUser.name);
    existingUser.updatedAt = new Date().toISOString();
    existingUser.verifiedAt = existingUser.verifiedAt || new Date().toISOString();
    store.users[email] = existingUser;
    const profile = await saveUserProfile(email, existingUser, {
      email,
      name: existingUser.name,
      avatarSeed: email,
    });

    const token = issueSession(email);

    await persistStore(CONFIG.storeFile, store);
    res.json({
      ok: true,
      token,
      email,
      name: existingUser.name,
      profile,
    });
  } catch (error) {
    await persistStore(CONFIG.storeFile, store).catch(() => {});
    res.status(error.status || 500).json({ error: error.message || "登录失败" });
  }
});

app.post("/api/auth/logout", async (req, res) => {
  try {
    const { token } = requireSession(req);
    delete store.sessions[token];
    await persistStore(CONFIG.storeFile, store);
    res.json({ ok: true });
  } catch (error) {
    res.status(401).json({ error: error.message || "未授权" });
  }
});

app.get("/api/sync/profile", async (req, res) => {
  try {
    const session = requireSession(req);
    const user = store.users[session.email] || buildDefaultUser(session.email);
    const profile = await readUserProfile(session.email, user);
    res.json({
      ok: true,
      email: session.email,
      profile,
      updatedAt: user.updatedAt || user.createdAt,
    });
  } catch (error) {
    res.status(401).json({ error: error.message || "未授权" });
  }
});

app.post("/api/sync/profile", async (req, res) => {
  try {
    const session = requireSession(req);
    const incomingProfile = req.body?.profile;
    if (!incomingProfile || typeof incomingProfile !== "object") {
      res.status(400).json({ error: "缺少 profile" });
      return;
    }

    const user = store.users[session.email] || buildDefaultUser(session.email);
    const profile = await saveUserProfile(session.email, user, incomingProfile);
    user.updatedAt = new Date().toISOString();
    store.users[session.email] = user;
    await persistStore(CONFIG.storeFile, store);

    res.json({
      ok: true,
      profile,
      updatedAt: user.updatedAt,
    });
  } catch (error) {
    res.status(401).json({ error: error.message || "未授权" });
  }
});

app.post("/api/extract-article", async (req, res) => {
  try {
    const sourceInput = String(req.body?.url || req.body?.input || "").trim();
    const sourceUrl = extractFirstHttpUrl(sourceInput) || sourceInput;
    if (!isSupportedArticleInput(sourceInput, sourceUrl)) {
      res.status(400).json({ error: "请输入有效链接，或直接粘贴带链接的分享文案" });
      return;
    }

    const result = isWechatArticleUrl(sourceUrl)
      ? await extractWechatArticle(sourceUrl)
      : isDouyinUrl(sourceUrl)
        ? await extractDouyinVideo(sourceInput)
      : isBilibiliInput(sourceInput, sourceUrl)
        ? await extractBilibiliVideo(sourceInput)
      : await extractGenericArticle(sourceUrl);

    res.json({
      ok: true,
      ...result,
    });
  } catch (error) {
    res.status(500).json({ error: error.message || "文章提取失败" });
  }
});

app.post("/api/transcribe-media", upload.single("file"), async (req, res) => {
  const uploadedPath = req.file?.path;
  try {
    if (!req.file?.path) {
      res.status(400).json({ error: "请先上传音频或视频文件" });
      return;
    }

    const mediaKind = inferUploadedMediaKind(req.file);
    const transcript = await transcribeMediaFile(req.file.path);
    const title = buildUploadedMediaTitle(req.file.originalname || req.file.filename || "", mediaKind);
    const sourceName = mediaKind === "video" ? "本地上传视频" : "本地上传录音";
    const content = [
      req.file.originalname ? `原始文件：${String(req.file.originalname).trim()}` : "",
      mediaKind === "video" ? "视频转写：" : "录音转写：",
      transcript,
    ]
      .filter(Boolean)
      .join("\n\n")
      .slice(0, 24000);

    res.json({
      ok: true,
      title,
      content,
      sourceName,
      sourceUrl: "",
      publishedAt: "",
      tool: "siliconflow-asr",
      mediaType: mediaKind === "video" ? "video-upload" : "audio-upload",
    });
  } catch (error) {
    res.status(500).json({ error: error.message || "音频/视频转写失败" });
  } finally {
    if (uploadedPath) {
      await fs.rm(uploadedPath, { force: true }).catch(() => {});
    }
  }
});

app.post("/api/article-ai", async (req, res) => {
  try {
    const prompt = String(req.body?.prompt || "").trim();
    const mode = String(req.body?.mode || "full").trim().toLowerCase();
    const selection = String(req.body?.selection || "").trim();
    const article = req.body?.article && typeof req.body.article === "object" ? req.body.article : {};
    const title = String(article.title || "").trim();
    const summary = String(article.summary || "").trim();
    const fullArticle = String(article.article || "").trim();
    const sourceName = String(article.sourceName || "").trim();
    const sourceUrl = String(article.sourceUrl || "").trim();

    if (!prompt) {
      res.status(400).json({ error: "请输入问题" });
      return;
    }
    if (!title || !fullArticle) {
      res.status(400).json({ error: "缺少文章正文，暂时无法问 AI" });
      return;
    }

    const reply = await requestMiniMaxAnswer({
      mode,
      prompt,
      selection,
      article: {
        title,
        summary,
        article: fullArticle,
        sourceName,
        sourceUrl,
      },
    });

    res.json({ ok: true, reply });
  } catch (error) {
    res.status(error.status || 500).json({ error: error.message || "AI 问答暂不可用，请稍后再试" });
  }
});

app.post("/api/clip-ai-draft", async (req, res) => {
  try {
    const title = String(req.body?.title || "").trim();
    const sourceUrl = String(req.body?.sourceUrl || "").trim();
    const sourceName = String(req.body?.sourceName || "").trim();
    const content = String(req.body?.content || "").trim();

    if (!content) {
      res.status(400).json({ error: "缺少可供整理的正文" });
      return;
    }

    const draft = await requestMiniMaxClipDraft({
      title,
      sourceUrl,
      sourceName,
      content,
    });
    res.json({ ok: true, ...draft });
  } catch (error) {
    res.status(error.status || 500).json({ error: error.message || "AI 整理暂不可用，请稍后再试" });
  }
});

app.get("/api/admin/users", async (req, res) => {
  try {
    requireAdminSession(req);
    const users = Object.entries(store.users)
      .map(([email, user]) => {
        const normalized = normalizeStoredUser(email, user);
        return {
          email: normalized.email,
          name: normalized.name,
          createdAt: normalized.createdAt,
          updatedAt: normalized.updatedAt,
          verifiedAt: normalized.verifiedAt,
          profileDir: resolveUserProfileDir(normalized.email, normalized),
        };
      })
      .sort((left, right) => String(right.updatedAt || "").localeCompare(String(left.updatedAt || "")));
    res.json({ ok: true, users });
  } catch (error) {
    res.status(error.status || 403).json({ error: error.message || "未授权" });
  }
});

app.post("/api/admin/users", async (req, res) => {
  try {
    requireAdminSession(req);
    const email = normalizeEmail(req.body?.email);
    const name = String(req.body?.name || "").trim();
    const password = String(req.body?.password || "");
    if (!isValidEmail(email)) throw badRequest("请输入有效邮箱");
    if (!name) throw badRequest("请填写名字");
    if (password.length < 6) throw badRequest("密码至少 6 位");
    if (store.users[email]) throw badRequest("这个邮箱已经存在");
    const nameKey = normalizeNameKey(name);
    const duplicateName = Object.entries(store.users).find(([userEmail, user]) => userEmail !== email && normalizeNameKey(user?.nameKey || user?.name || "") === nameKey);
    if (duplicateName) throw badRequest("这个名字已经被使用");

    const now = new Date().toISOString();
    const user = normalizeStoredUser(email, {
      ...buildDefaultUser(email),
      name,
      nameKey,
      passwordHash: hashPassword(password),
      verifiedAt: now,
      createdAt: now,
      updatedAt: now,
    });
    store.users[email] = user;
    await saveUserProfile(email, user, {
      ...userDefaultProfile(email, user),
      name,
    });
    await saveStore(CONFIG.storeFile, store);
    res.json({ ok: true, user: sanitizeAdminUser(store.users[email]) });
  } catch (error) {
    res.status(error.status || 400).json({ error: error.message || "创建用户失败" });
  }
});

app.patch("/api/admin/users", async (req, res) => {
  try {
    requireAdminSession(req);
    const email = normalizeEmail(req.body?.email);
    const nextName = String(req.body?.name || "").trim();
    const nextPassword = String(req.body?.password || "");
    const existingUser = store.users[email];
    if (!existingUser) throw badRequest("没有找到这个用户", 404);
    if (!nextName && !nextPassword) throw badRequest("至少修改名字或密码其中一项");
    const normalized = normalizeStoredUser(email, existingUser);
    if (nextName) {
      const nameKey = normalizeNameKey(nextName);
      const duplicateName = Object.entries(store.users).find(([userEmail, user]) => userEmail !== email && normalizeNameKey(user?.nameKey || user?.name || "") === nameKey);
      if (duplicateName) throw badRequest("这个名字已经被使用");
      normalized.name = nextName;
      normalized.nameKey = nameKey;
    }
    if (nextPassword) {
      if (nextPassword.length < 6) throw badRequest("密码至少 6 位");
      normalized.passwordHash = hashPassword(nextPassword);
    }
    normalized.updatedAt = new Date().toISOString();
    store.users[email] = normalized;
    const currentProfile = await readUserProfile(email, normalized);
    await saveUserProfile(email, normalized, {
      ...currentProfile,
      name: normalized.name,
    });
    await saveStore(CONFIG.storeFile, store);
    res.json({ ok: true, user: sanitizeAdminUser(store.users[email]) });
  } catch (error) {
    res.status(error.status || 400).json({ error: error.message || "更新用户失败" });
  }
});

app.delete("/api/admin/users", async (req, res) => {
  try {
    const adminSession = requireAdminSession(req);
    const email = normalizeEmail(req.query?.email);
    if (!email) throw badRequest("缺少用户邮箱");
    if (email === adminSession.email) throw badRequest("不能删除当前管理员账号");
    const existingUser = store.users[email];
    if (!existingUser) throw badRequest("没有找到这个用户", 404);
    const normalized = normalizeStoredUser(email, existingUser);
    const dirPath = resolveUserProfileDir(email, normalized);
    delete store.users[email];
    delete store.codes[email];
    for (const [token, session] of Object.entries(store.sessions)) {
      if (normalizeEmail(session?.email || "") === email) {
        delete store.sessions[token];
      }
    }
    await fs.rm(dirPath, { recursive: true, force: true }).catch(() => {});
    await saveStore(CONFIG.storeFile, store);
    res.json({ ok: true });
  } catch (error) {
    res.status(error.status || 400).json({ error: error.message || "删除用户失败" });
  }
});

app.use(express.static(rootDir, { extensions: ["html"] }));

app.listen(CONFIG.port, () => {
  console.log(`Neural Junction auth server listening on http://127.0.0.1:${CONFIG.port}`);
});

function requireSession(req) {
  const authorization = String(req.headers.authorization || "");
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : "";
  const session = store.sessions[token];
  if (!token || !session || Date.now() > Number(session.expiresAt || 0)) {
    throw new Error("登录状态无效，请重新登录");
  }
  return { token, ...session };
}

function requireAdminSession(req) {
  const session = requireSession(req);
  if (!CONFIG.adminEmails.includes(normalizeEmail(session.email))) {
    throw badRequest("当前账号没有管理权限", 403);
  }
  return session;
}

function isValidHttpUrl(value) {
  try {
    const parsed = new URL(String(value || "").trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function isWechatArticleUrl(value) {
  try {
    const parsed = new URL(String(value || "").trim());
    return /(^|\.)mp\.weixin\.qq\.com$/i.test(parsed.hostname);
  } catch {
    return false;
  }
}

function isDouyinUrl(value) {
  try {
    const parsed = new URL(String(value || "").trim());
    return /(^|\.)douyin\.com$/i.test(parsed.hostname) || /(^|\.)iesdouyin\.com$/i.test(parsed.hostname);
  } catch {
    return false;
  }
}

function isBilibiliUrl(value) {
  try {
    const parsed = new URL(String(value || "").trim());
    return /(^|\.)bilibili\.com$/i.test(parsed.hostname) || /(^|\.)b23\.tv$/i.test(parsed.hostname);
  } catch {
    return false;
  }
}

function extractFirstHttpUrl(value) {
  const match = String(value || "").match(/https?:\/\/[^\s]+/i);
  if (!match) return "";
  return String(match[0] || "")
    .trim()
    .replace(/[)\]}>》】），。,!！?？;；:'"“”‘’]+$/u, "");
}

function isSupportedArticleInput(rawInput, extractedUrl) {
  const sourceInput = String(rawInput || "").trim();
  const sourceUrl = String(extractedUrl || "").trim();
  if (isValidHttpUrl(sourceUrl)) return true;
  if (!sourceInput) return false;
  return /(v\.douyin\.com|douyin\.com\/(?:video|note)|iesdouyin\.com|mp\.weixin\.qq\.com|bilibili\.com\/video|b23\.tv\/|BV[a-zA-Z0-9]+)/i.test(sourceInput);
}

function isBilibiliInput(rawInput, extractedUrl) {
  const sourceInput = String(rawInput || "").trim();
  const sourceUrl = String(extractedUrl || "").trim();
  return isBilibiliUrl(sourceUrl) || Boolean(extractBilibiliBvid(sourceInput));
}

function extractBilibiliBvid(value) {
  const text = String(value || "");
  return (
    text.match(/(?:bilibili\.com\/video\/|b23\.tv\/)(BV[a-zA-Z0-9]+)/i)?.[1] ||
    text.match(/\b(BV[a-zA-Z0-9]{10,})\b/)?.[1] ||
    ""
  );
}

function extractDouyinVideoId(value) {
  const text = String(value || "");
  return (
    text.match(/[?&](?:modal_id|aweme_id)=([0-9]{12,})/i)?.[1] ||
    text.match(/\/(?:video|note)\/([0-9]{12,})/i)?.[1] ||
    text.match(/\b([0-9]{16,})\b/)?.[1] ||
    ""
  );
}

async function extractWechatArticle(sourceUrl) {
  await fs.access(WECHAT_DOWNLOADER);
  const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "ai-insights-wechat-"));
  try {
    const { stdout, stderr } = await execFileAsync(
      process.execPath,
      [WECHAT_DOWNLOADER, sourceUrl, "--output", tempRoot, "--no-image", "--no-video"],
      {
        cwd: WECHAT_TOOLKIT_DIR,
        timeout: 180000,
        maxBuffer: 16 * 1024 * 1024,
      },
    );

    const mdPath = await findFirstFile(tempRoot, "article.md");
    const metaPath = await findFirstFile(tempRoot, "metadata.json");
    if (!mdPath || !metaPath) {
      throw new Error(stderr?.trim() || stdout?.trim() || "公众号文章下载完成，但未找到输出文件");
    }

    const [markdown, rawMeta] = await Promise.all([
      fs.readFile(mdPath, "utf8"),
      fs.readFile(metaPath, "utf8"),
    ]);
    const metadata = JSON.parse(rawMeta);
    return {
      title: String(metadata.title || "").trim() || inferTitleFromMarkdown(markdown),
      content: normalizeExtractedMarkdown(markdown),
      sourceName: String(metadata.author || metadata.nickname || "微信公众号").trim() || "微信公众号",
      sourceUrl,
      publishedAt: String(metadata.publishTime || "").trim(),
      tool: "wechat-toolkit",
    };
  } catch (error) {
    const message = String(error?.stderr || error?.stdout || error?.message || "").trim();
    throw new Error(message || "公众号文章提取失败");
  } finally {
    await fs.rm(tempRoot, { recursive: true, force: true }).catch(() => {});
  }
}

async function extractGenericArticle(sourceUrl) {
  try {
    const readerUrl = buildReaderProxyUrl(sourceUrl);
    const response = await fetch(readerUrl);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const rawText = String(await response.text()).trim();
    const lines = rawText
      .replace(/^Title:\s*/i, "")
      .split(/\n+/)
      .map((line) => line.trim())
      .filter(Boolean);

    return {
      title: lines[0] || inferSourceName(sourceUrl),
      content: rawText.slice(0, 12000),
      sourceName: inferSourceName(sourceUrl),
      sourceUrl,
      publishedAt: "",
      tool: "reader-proxy",
    };
  } catch {
    const response = await fetch(sourceUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      },
    });
    if (!response.ok) {
      throw new Error(`正文提取失败：HTTP ${response.status}`);
    }
    const html = String(await response.text() || "");
    const title = inferTitleFromHtml(html) || inferSourceName(sourceUrl);
    return {
      title,
      content: stripHtmlToText(html).slice(0, 12000),
      sourceName: inferSourceName(sourceUrl),
      sourceUrl,
      publishedAt: "",
      tool: "direct-fetch",
    };
  }
}

async function extractDouyinVideo(rawInput) {
  if (!CONFIG.siliconflowApiKey) {
    throw new Error("抖音视频转字幕暂不可用，请先配置硅基流动 API");
  }

  const sourceUrl = extractFirstHttpUrl(rawInput);
  if (!sourceUrl) {
    throw new Error("没有在分享文案里识别到抖音链接");
  }

  const resolvedUrl = await resolveFinalUrl(sourceUrl).catch(() => sourceUrl);
  const awemeId = extractDouyinVideoId(rawInput) || extractDouyinVideoId(resolvedUrl) || extractDouyinVideoId(sourceUrl);
  const normalizedVideoUrl = awemeId ? `https://www.douyin.com/video/${awemeId}` : resolvedUrl || sourceUrl;
  const shareText = deriveDouyinShareText(rawInput, normalizedVideoUrl);
  const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "ai-insights-douyin-"));
  try {
    const downloadResult = (await downloadDouyinWithFetchSkill({ sourceUrl: normalizedVideoUrl, tempRoot }).catch(() => null))
      || (await downloadDouyinWithYtDlp({ sourceUrl: normalizedVideoUrl, tempRoot }));
    const transcript = await transcribeMediaFile(downloadResult.videoPath);
    const title = buildDouyinClipTitle({
      title: downloadResult.title,
      shareText,
      description: downloadResult.description,
      transcript,
      videoId: downloadResult.videoId || awemeId || "",
    });
    const sourceName = String(downloadResult.uploader || "").trim() ? `抖音 · ${String(downloadResult.uploader).trim()}` : "抖音视频";
    const content = [
      shareText ? `分享文案：${shareText}` : "",
      downloadResult.description ? `原视频文案：${String(downloadResult.description).trim()}` : "",
      "视频字幕转写：",
      transcript,
    ]
      .filter(Boolean)
      .join("\n\n")
      .slice(0, 20000);
    return {
      title,
      content,
      sourceName,
      sourceUrl: normalizedVideoUrl,
      publishedAt: normalizeVideoDate(downloadResult.uploadDate || ""),
      tool: downloadResult.tool || "douyin-video-fetch",
      mediaType: "douyin-video",
    };
  } finally {
    await fs.rm(tempRoot, { recursive: true, force: true }).catch(() => {});
  }
}

async function extractBilibiliVideo(rawInput) {
  const detectedUrl = extractFirstHttpUrl(rawInput);
  const bvid = extractBilibiliBvid(rawInput);
  const sourceRef = detectedUrl || bvid;
  if (!sourceRef) {
    throw new Error("没有在分享文案里识别到 B 站链接");
  }

  const resolvedUrl = detectedUrl ? await resolveFinalUrl(detectedUrl).catch(() => detectedUrl) : `https://www.bilibili.com/video/${bvid}`;
  const normalizedVideoUrl = extractBilibiliBvid(resolvedUrl)
    ? `https://www.bilibili.com/video/${extractBilibiliBvid(resolvedUrl)}`
    : resolvedUrl;
  const shareText = deriveBilibiliShareText(rawInput, normalizedVideoUrl);
  const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "ai-insights-bilibili-"));
  try {
    const info = await readBilibiliInfo(normalizedVideoUrl);
    const subtitleText = await downloadBilibiliSubtitleText({ sourceUrl: normalizedVideoUrl, tempRoot }).catch(() => "");
    let transcript = subtitleText;

    if (!transcript) {
      if (!CONFIG.siliconflowApiKey) {
        throw new Error("B站视频没有可用字幕，当前也没有配置视频转写能力");
      }
      const downloadResult = await downloadBilibiliVideoWithSkill({ sourceUrl: normalizedVideoUrl, tempRoot });
      transcript = await transcribeMediaFile(downloadResult.videoPath);
    }

    const title = buildBilibiliClipTitle({
      title: info.title,
      shareText,
      description: info.description,
      transcript,
      bvid: info.bvid || extractBilibiliBvid(normalizedVideoUrl),
    });
    const sourceName = String(info.author || "").trim() ? `B站 · ${String(info.author).trim()}` : "B站视频";
    const content = [
      shareText ? `分享文案：${shareText}` : "",
      info.description ? `原视频简介：${String(info.description).trim()}` : "",
      subtitleText ? "视频字幕：" : "视频转写：",
      transcript,
    ]
      .filter(Boolean)
      .join("\n\n")
      .slice(0, 24000);
    return {
      title,
      content,
      sourceName,
      sourceUrl: normalizedVideoUrl,
      publishedAt: normalizeVideoDate(""),
      tool: subtitleText ? "bilibili-all-in-one.subtitle" : "bilibili-all-in-one.download",
      mediaType: "bilibili-video",
    };
  } finally {
    await fs.rm(tempRoot, { recursive: true, force: true }).catch(() => {});
  }
}

async function runBilibiliSkill(skill, action, params = {}) {
  await fs.access(BILIBILI_SKILL_ENTRY);
  const { stdout, stderr } = await execFileAsync("python3", [BILIBILI_SKILL_ENTRY, skill, action, JSON.stringify(params)], {
    cwd: BILIBILI_SKILL_DIR,
    timeout: 240000,
    maxBuffer: 16 * 1024 * 1024,
  });
  const parsed = JSON.parse(String(stdout || "{}"));
  if (!parsed?.success) {
    throw new Error(parsed?.message || String(stderr || "").trim() || "B站技能执行失败");
  }
  return parsed;
}

async function readBilibiliInfo(sourceUrl) {
  const info = await runBilibiliSkill("downloader", "get_info", { url: sourceUrl });
  return {
    bvid: String(info?.bvid || extractBilibiliBvid(sourceUrl) || "").trim(),
    title: String(info?.title || "").trim(),
    description: String(info?.description || "").trim(),
    author: String(info?.author?.name || "").trim(),
  };
}

async function downloadBilibiliSubtitleText({ sourceUrl, tempRoot }) {
  const listed = await runBilibiliSkill("subtitle", "list", { url: sourceUrl });
  const subtitles = Array.isArray(listed?.subtitles) ? listed.subtitles : [];
  if (!subtitles.length) return "";

  const preferred = ["zh-CN", "zh-Hans", "zh-Hant", "ai-zh"];
  const targetLanguage =
    preferred.find((lan) => subtitles.some((entry) => String(entry?.language || "").toLowerCase() === lan.toLowerCase()))
    || subtitles.find((entry) => String(entry?.language || "").toLowerCase().startsWith("zh"))?.language
    || subtitles[0]?.language;
  if (!targetLanguage) return "";

  const downloaded = await runBilibiliSkill("subtitle", "download", {
    url: sourceUrl,
    language: targetLanguage,
    format: "txt",
    output_dir: tempRoot,
  });
  const filepath = String(downloaded?.filepath || "").trim();
  if (!filepath) return "";
  const content = await fs.readFile(filepath, "utf8");
  return normalizeVideoTranscript(content);
}

async function downloadBilibiliVideoWithSkill({ sourceUrl, tempRoot }) {
  const downloaded = await runBilibiliSkill("downloader", "download", {
    url: sourceUrl,
    quality: "360p",
    output_dir: tempRoot,
    format: "mp3",
  });
  const videoPath = String(downloaded?.filepath || "").trim();
  if (!videoPath) {
    throw new Error("B站视频下载失败");
  }
  return {
    videoPath,
    title: String(downloaded?.title || "").trim(),
    bvid: String(downloaded?.bvid || extractBilibiliBvid(sourceUrl) || "").trim(),
    tool: "bilibili-all-in-one.download",
  };
}

async function resolveFinalUrl(sourceUrl) {
  const response = await fetch(sourceUrl, {
    redirect: "follow",
    headers: {
      "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    },
  });
  return response.url || sourceUrl;
}

async function downloadDouyinWithFetchSkill({ sourceUrl, tempRoot }) {
  await fs.access(DOUYIN_FETCH_SCRIPT);
  const { stdout } = await execFileAsync("python3", [DOUYIN_FETCH_SCRIPT, "--json", "--output-dir", tempRoot, sourceUrl], {
    cwd: DOUYIN_FETCH_SKILL_DIR,
    timeout: 240000,
    maxBuffer: 16 * 1024 * 1024,
  });
  const parsed = JSON.parse(stdout || "{}");
  const item = Array.isArray(parsed.items) ? parsed.items.find((entry) => entry && entry.ok) : null;
  const videoPath = item?.output || (await findFirstMediaFile(tempRoot, [".mp4", ".mov", ".m4v", ".webm"]));
  if (!videoPath) {
    throw new Error("抖音视频下载失败");
  }
  const meta = await readYtDlpMetadata(sourceUrl).catch(() => ({}));
  return {
    videoPath,
    videoId: item?.video_id || "",
    title: meta.title || "",
    uploader: meta.uploader || "",
    description: meta.description || "",
    uploadDate: meta.upload_date || "",
    tool: "douyin-video-fetch",
  };
}

async function downloadDouyinWithYtDlp({ sourceUrl, tempRoot }) {
  const outputTemplate = path.join(tempRoot, "%(id)s.%(ext)s");
  const meta = await readYtDlpMetadata(sourceUrl).catch(() => ({}));
  const cookieArgs = buildDouyinYtDlpCookieArgs();
  try {
    await execFileAsync(YTDLP_BIN, [...cookieArgs, "--no-playlist", "-o", outputTemplate, sourceUrl], {
      cwd: tempRoot,
      timeout: 240000,
      maxBuffer: 16 * 1024 * 1024,
    });
  } catch {
    await execFileAsync(YTDLP_BIN, ["--no-playlist", "-o", outputTemplate, sourceUrl], {
      cwd: tempRoot,
      timeout: 240000,
      maxBuffer: 16 * 1024 * 1024,
    });
  }
  const videoPath = await findFirstMediaFile(tempRoot, [".mp4", ".mov", ".m4v", ".webm"]);
  if (!videoPath) {
    throw new Error("抖音视频下载失败");
  }
  return {
    videoPath,
    title: meta.title || "",
    uploader: meta.uploader || "",
    description: meta.description || "",
    uploadDate: meta.upload_date || "",
    tool: "yt-dlp",
  };
}

async function readYtDlpMetadata(sourceUrl) {
  const cookieArgs = buildDouyinYtDlpCookieArgs();
  try {
    const { stdout } = await execFileAsync(YTDLP_BIN, [...cookieArgs, "--dump-single-json", "--no-playlist", sourceUrl], {
      timeout: 120000,
      maxBuffer: 16 * 1024 * 1024,
    });
    return JSON.parse(stdout || "{}");
  } catch {
    const { stdout } = await execFileAsync(YTDLP_BIN, ["--dump-single-json", "--no-playlist", sourceUrl], {
      timeout: 120000,
      maxBuffer: 16 * 1024 * 1024,
    });
    return JSON.parse(stdout || "{}");
  }
}

function buildDouyinYtDlpCookieArgs() {
  return DOUYIN_CHROME_PROFILE ? ["--cookies-from-browser", `chrome:${DOUYIN_CHROME_PROFILE}`] : [];
}

async function transcribeMediaFile(inputPath) {
  const audioPath = `${inputPath}.wav`;
  try {
    await execFileAsync("/opt/homebrew/bin/ffmpeg", ["-i", inputPath, "-ar", "16000", "-ac", "1", "-y", audioPath], {
      timeout: 180000,
      maxBuffer: 16 * 1024 * 1024,
    });
    const form = new FormData();
    form.set("model", CONFIG.siliconflowAsrModel);
    form.set("file", new Blob([await fs.readFile(audioPath)], { type: "audio/wav" }), path.basename(audioPath));
    const response = await fetch(`${String(CONFIG.siliconflowApiBase || "").replace(/\/$/, "")}/audio/transcriptions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${CONFIG.siliconflowApiKey}`,
      },
      body: form,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data?.error?.message || data?.message || "视频转字幕失败");
    }
    const text = String(data?.text || data?.result || "").trim();
    if (!text) {
      throw new Error("视频转字幕结果为空");
    }
    return text;
  } finally {
    await fs.rm(audioPath, { force: true }).catch(() => {});
  }
}

function inferUploadedMediaKind(file) {
  const mime = String(file?.mimetype || "").toLowerCase();
  const name = String(file?.originalname || file?.filename || "").toLowerCase();
  if (mime.startsWith("video/")) return "video";
  if (mime.startsWith("audio/")) return "audio";
  if (/\.(mp4|mov|m4v|webm|mkv|avi)$/i.test(name)) return "video";
  return "audio";
}

function buildUploadedMediaTitle(filename, mediaKind) {
  const base = String(filename || "")
    .trim()
    .replace(/\.[^.]+$/u, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (base) return base;
  return mediaKind === "video" ? "上传视频转写" : "上传录音转写";
}

function normalizeVideoTranscript(value) {
  return String(value || "")
    .replace(/\r/g, "\n")
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
    .join("\n")
    .trim();
}

function buildReaderProxyUrl(url) {
  const safe = String(url || "").trim();
  return `https://r.jina.ai/http://${safe.replace(/^https?:\/\//, "")}`;
}

function normalizeVideoDate(value) {
  const raw = String(value || "").trim();
  if (/^\d{8}$/.test(raw)) {
    return `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`;
  }
  return raw;
}

function deriveDouyinShareText(rawInput, resolvedUrl) {
  const headline = extractDouyinShareHeadline(rawInput);
  const text = String(rawInput || "")
    .replace(new RegExp(escapeRegExp(String(resolvedUrl || "")), "g"), " ")
    .replace(/https?:\/\/[^\s]+/gi, " ")
    .replace(/^\s*\d+(?:\.\d+)?\s*/u, " ")
    .replace(/复制打开抖音[，,。.\s]*/gu, " ")
    .replace(/看看【[^】]*】/gu, " ")
    .replace(/\s+\d{2}\/\d{2}\s+[A-Za-z0-9]{2,8}[:/@.].*$/u, " ")
    .replace(/\s+[A-Za-z0-9]{2,8}[:/@.][^\s]*\s*$/u, " ")
    .replace(/[\/|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const cleaned = text
    .replace(/^[^\p{L}\p{N}\u4e00-\u9fff]+|[^\p{L}\p{N}\u4e00-\u9fff]+$/gu, "")
    .replace(/[：:]\s*$/g, "")
    .slice(0, 80);
  return headline || cleaned;
}

function deriveBilibiliShareText(rawInput, resolvedUrl) {
  const headline = extractBilibiliShareHeadline(rawInput);
  const text = String(rawInput || "")
    .replace(new RegExp(escapeRegExp(String(resolvedUrl || "")), "g"), " ")
    .replace(/https?:\/\/[^\s]+/gi, " ")
    .replace(/^\s*\d+(?:\.\d+)?\s*/u, " ")
    .replace(/复制打开哔哩哔哩[，,。.\s]*看看/gu, " ")
    .replace(/复制打开哔哩哔哩[，,。.\s]*/gu, " ")
    .replace(/看看【[^】]*】/gu, " ")
    .replace(/\s+\d{2}\/\d{2}\s+[A-Za-z0-9]{2,8}[:/@.].*$/u, " ")
    .replace(/\s+[A-Za-z0-9]{2,8}[:/@.][^\s]*\s*$/u, " ")
    .replace(/[\/|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const cleaned = text
    .replace(/^[^\p{L}\p{N}\u4e00-\u9fff]+|[^\p{L}\p{N}\u4e00-\u9fff]+$/gu, "")
    .replace(/[：:]\s*$/g, "")
    .slice(0, 120);
  return headline || cleaned;
}

function escapeRegExp(value) {
  return String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildDouyinClipTitle({ title = "", shareText = "", description = "", transcript = "", videoId = "" }) {
  const candidates = [
    extractDouyinShareHeadline(shareText),
    title,
    shareText,
    description,
    firstSentence(transcript),
    `抖音视频 ${videoId}`,
  ]
    .map((value) => String(value || "").trim())
    .map((value) => value.replace(/^["“”'‘’]+|["“”'‘’]+$/g, ""))
    .map((value) => value.replace(/^[^\p{L}\p{N}\u4e00-\u9fff]+|[^\p{L}\p{N}\u4e00-\u9fff]+$/gu, ""))
    .filter((value) => isUsefulDouyinTitle(value));
  return String(candidates[0] || "抖音视频转写").slice(0, 80);
}

function buildBilibiliClipTitle({ title = "", shareText = "", description = "", transcript = "", bvid = "" }) {
  const candidates = [
    extractBilibiliShareHeadline(shareText),
    title,
    shareText,
    description,
    firstSentence(transcript),
    bvid ? `B站视频 ${bvid}` : "",
  ]
    .map((value) => String(value || "").trim())
    .map((value) => value.replace(/^["“”'‘’]+|["“”'‘’]+$/g, ""))
    .map((value) => value.replace(/^[^\p{L}\p{N}\u4e00-\u9fff]+|[^\p{L}\p{N}\u4e00-\u9fff]+$/gu, ""))
    .filter((value) => isUsefulBilibiliTitle(value));
  return String(candidates[0] || "B站视频转写").slice(0, 80);
}

function extractDouyinShareHeadline(value) {
  const text = String(value || "").trim();
  if (!text) return "";
  const cleaned = text
    .replace(/^\s*\d+(?:\.\d+)?\s*/u, " ")
    .replace(/复制打开抖音[，,。.\s]*/gu, " ")
    .replace(/看看【[^】]*】/gu, " ")
    .replace(/https?:\/\/[^\s]+/gi, " ")
    .replace(/\s+\d{2}\/\d{2}\s+[A-Za-z0-9]{2,8}[:/@.].*$/u, " ")
    .replace(/\s+[A-Za-z0-9]{2,8}[:/@.][^\s]*\s*$/u, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (cleaned) return cleaned.slice(0, 80);
  return "";
}

function extractBilibiliShareHeadline(value) {
  const text = String(value || "").trim();
  if (!text) return "";
  const bracketHeadline = text.match(/【[^】]+】\s*([\s\S]+?)(?:https?:\/\/|$)/u);
  if (bracketHeadline) {
    const picked = String(bracketHeadline[1] || "").replace(/https?:\/\/[^\s]+/gi, " ").replace(/\s+/g, " ").trim();
    if (picked) return picked.slice(0, 80);
  }
  const cleaned = text
    .replace(/^\s*\d+(?:\.\d+)?\s*/u, " ")
    .replace(/复制打开哔哩哔哩[，,。.\s]*看看/gu, " ")
    .replace(/复制打开哔哩哔哩[，,。.\s]*/gu, " ")
    .replace(/看看【[^】]*】/gu, " ")
    .replace(/https?:\/\/[^\s]+/gi, " ")
    .replace(/\s+\d{2}\/\d{2}\s+[A-Za-z0-9]{2,8}[:/@.].*$/u, " ")
    .replace(/\s+[A-Za-z0-9]{2,8}[:/@.][^\s]*\s*$/u, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned ? cleaned.slice(0, 80) : "";
}

function isUsefulDouyinTitle(value) {
  const title = String(value || "").trim();
  if (!title || title === "/") return false;
  if (title.length < 4) return false;
  if (/^(ai|视频|抖音视频|douyin)$/i.test(title)) return false;
  return true;
}

function isUsefulBilibiliTitle(value) {
  const title = String(value || "").trim();
  if (!title || title === "/") return false;
  if (title.length < 4) return false;
  if (/^(ai|视频|b站视频|bilibili)$/i.test(title)) return false;
  return true;
}

function firstSentence(text) {
  const normalized = String(text || "").trim().replace(/\s+/g, " ");
  if (!normalized) return "";
  return normalized.split(/[。！？!?]/)[0]?.trim() || normalized.slice(0, 40);
}

function inferSourceName(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "网页链接";
  }
}

function inferTitleFromMarkdown(markdown) {
  const match = String(markdown || "").match(/^#\s+(.+)$/m);
  return match ? match[1].trim() : "未命名文章";
}

function inferTitleFromHtml(html) {
  const titleMatch = String(html || "").match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return titleMatch ? decodeHtmlEntities(titleMatch[1]).trim() : "";
}

function normalizeExtractedMarkdown(markdown) {
  return String(markdown || "")
    .replace(/^#\s+.*$/m, "")
    .replace(/^>\s+\*\*作者\*\*.*$/gm, "")
    .replace(/^>\s+\*\*时间\*\*.*$/gm, "")
    .replace(/^>\s+\*\*摘要\*\*.*$/gm, "")
    .replace(/^>\s+\*\*原文\*\*.*$/gm, "")
    .replace(/^---$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, 20000);
}

function stripHtmlToText(html) {
  return decodeHtmlEntities(
    String(html || "")
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/p>/gi, "\n\n")
      .replace(/<\/div>/gi, "\n")
      .replace(/<\/h[1-6]>/gi, "\n\n")
      .replace(/<[^>]+>/g, " ")
      .replace(/\n{3,}/g, "\n\n")
      .replace(/[ \t]{2,}/g, " ")
      .trim(),
  );
}

function decodeHtmlEntities(text) {
  return String(text || "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, "\"")
    .replace(/&#39;/g, "'");
}

async function findFirstFile(root, fileName) {
  const entries = await fs.readdir(root, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(root, entry.name);
    if (entry.isFile() && entry.name === fileName) {
      return fullPath;
    }
    if (entry.isDirectory()) {
      const found = await findFirstFile(fullPath, fileName);
      if (found) return found;
    }
  }
  return "";
}

async function findFirstMediaFile(root, extensions) {
  const entries = await fs.readdir(root, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(root, entry.name);
    if (entry.isFile() && extensions.some((ext) => entry.name.toLowerCase().endsWith(ext))) {
      return fullPath;
    }
    if (entry.isDirectory()) {
      const found = await findFirstMediaFile(fullPath, extensions);
      if (found) return found;
    }
  }
  return "";
}

async function loadConfig() {
  const envFile = path.join(process.env.HOME || "", "Library", "Application Support", "ai-insights", "auth-sync.env");
  const rawEnv = await readOptionalFile(envFile);
  const parsedEnv = parseEnv(rawEnv);

  return {
    port: Number(parsedEnv.PORT || process.env.PORT || 8787),
    smtpHost: parsedEnv.SMTP_HOST || process.env.SMTP_HOST || "smtp.163.com",
    smtpPort: Number(parsedEnv.SMTP_PORT || process.env.SMTP_PORT || 465),
    smtpSecure: String(parsedEnv.SMTP_SECURE || process.env.SMTP_SECURE || "true") !== "false",
    smtpUser: parsedEnv.SMTP_USER || process.env.SMTP_USER || "",
    smtpPass: parsedEnv.SMTP_PASS || process.env.SMTP_PASS || "",
    smtpFrom: parsedEnv.SMTP_FROM || process.env.SMTP_FROM || parsedEnv.SMTP_USER || process.env.SMTP_USER || "",
    relaySecret: parsedEnv.MAIL_RELAY_SECRET || process.env.MAIL_RELAY_SECRET || "",
    siliconflowApiKey: parsedEnv.SILICONFLOW_API_KEY || process.env.SILICONFLOW_API_KEY || "",
    siliconflowApiBase: parsedEnv.SILICONFLOW_API_BASE || process.env.SILICONFLOW_API_BASE || "https://api.siliconflow.cn/v1",
    siliconflowAsrModel: parsedEnv.SILICONFLOW_ASR_MODEL || process.env.SILICONFLOW_ASR_MODEL || "FunAudioLLM/SenseVoiceSmall",
    minimaxApiKey: parsedEnv.MINIMAX_API_KEY || process.env.MINIMAX_API_KEY || "",
    minimaxApiBase: parsedEnv.MINIMAX_API_BASE || process.env.MINIMAX_API_BASE || "https://api.minimaxi.com/anthropic/v1",
    minimaxModel: parsedEnv.MINIMAX_MODEL || process.env.MINIMAX_MODEL || "MiniMax-M2.7",
    adminEmails: parseAdminEmails(parsedEnv.ADMIN_EMAILS || process.env.ADMIN_EMAILS || "mail@bndsfbr.top,fuborui2009@126.com,neuraljunction@163.com,admin@njai.tech"),
    usersRoot:
      parsedEnv.USERS_ROOT ||
      process.env.USERS_ROOT ||
      path.join(process.env.HOME || rootDir, "Library", "Application Support", "ai-insights", "users"),
    storeFile:
      parsedEnv.STORE_FILE ||
      process.env.STORE_FILE ||
      path.join(process.env.HOME || rootDir, "Library", "Application Support", "ai-insights", "auth-sync-store.json"),
  };
}

async function requestMiniMaxAnswer(payload) {
  if (!CONFIG.minimaxApiKey) {
    throw badRequest("AI 问答暂不可用，请稍后再试", 503);
  }
  const mode = String(payload?.mode || "full").trim().toLowerCase();

  const response = await fetch(`${String(CONFIG.minimaxApiBase || "").replace(/\/$/, "")}/messages`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": CONFIG.minimaxApiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: CONFIG.minimaxModel,
      max_tokens: mode === "selection" ? 420 : 640,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: buildArticleAiPrompt(payload),
            },
          ],
        },
      ],
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw badRequest(data?.error?.message || data?.message || "AI 问答暂不可用，请稍后再试", response.status || 503);
  }

  const reply = Array.isArray(data?.content)
    ? data.content
        .map((entry) => String(entry?.text || "").trim())
        .filter(Boolean)
        .join("\n\n")
    : String(data?.reply || data?.message || "").trim();

  if (!reply) {
    throw badRequest("AI 没有返回有效内容，请稍后再试", 502);
  }
  return reply;
}

async function requestMiniMaxClipDraft(payload) {
  if (!CONFIG.minimaxApiKey) {
    throw badRequest("AI 整理暂不可用，请稍后再试", 503);
  }

  const response = await fetch(`${String(CONFIG.minimaxApiBase || "").replace(/\/$/, "")}/messages`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": CONFIG.minimaxApiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: CONFIG.minimaxModel,
      max_tokens: 5000,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: buildClipAiDraftPrompt(payload),
            },
          ],
        },
      ],
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw badRequest(data?.error?.message || data?.message || "AI 整理暂不可用，请稍后再试", response.status || 503);
  }
  if (!data || Object.keys(data).length === 0) {
    throw badRequest("AI 服务响应异常，请稍后重试", 502);
  }
  const rawReply = Array.isArray(data?.content)
    ? data.content.map((entry) => String(entry?.text || "").trim()).filter(Boolean).join("\n\n")
    : String(data?.reply || data?.message || "").trim();
  if (!rawReply) {
    throw badRequest("AI 返回内容为空，请稍后重试", 502);
  }
  const parsed = extractJsonObject(rawReply);
  if (!parsed) {
    throw badRequest("AI 返回格式不正确，请稍后重试", 502);
  }
  return {
    title: String(parsed.title || payload?.title || "").trim(),
    tags: normalizeTagsOutput(parsed.tags),
    summary: String(parsed.summary || "").trim(),
    processedContent: String(parsed.processedContent || payload?.content || "").trim(),
  };
}

function buildClipAiDraftPrompt(payload) {
  const title = String(payload?.title || "").trim();
  const sourceName = String(payload?.sourceName || "").trim();
  const sourceUrl = String(payload?.sourceUrl || "").trim();
  const content = String(payload?.content || "").trim();
  return [
    "你是 Neural Junction 的中文知识库整理助手。",
    "请根据下面的原文内容，为剪藏条目生成标题、标签、概括，并整理转录稿。",
    "输出要求：",
    "1. 只返回 JSON，不要解释，不要 Markdown 代码块。",
    "2. JSON 结构固定为 {\"title\":\"...\",\"tags\":[\"...\"],\"summary\":\"...\",\"processedContent\":\"...\"}。",
    "3. title 必须是自然中文标题，适合站内正文页显示。",
    "4. tags 给 2 到 4 个中文标签，简短直接。",
    "5. summary 用简体中文，控制在 170 到 240 个中文字符之间，写成一段顺畅概括。",
    "6. processedContent 整理规则：",
    "   - 完全删除视频简介、作者自我介绍、广告推广等无关内容，只保留正文转录部分",
    "   - 删除语气词、重复词、卡顿词等杂质，修正明显的转录错误",
    "   - 必须分成至少 3 个自然段（每段一到三句话），段落之间用空行分隔",
    "   - 保持原文原意不变，不添加任何新内容，不修改任何实质信息",
    "7. 不要输出英文残片或营销口号，不要编造原文没有的具体事实。",
    "",
    title ? `已有标题：${title}` : "",
    sourceName ? `来源：${sourceName}` : "",
    sourceUrl ? `链接：${sourceUrl}` : "",
    "转录稿内容：",
    content,
  ]
    .filter(Boolean)
    .join("\n");
}

function extractJsonObject(value) {
  const text = String(value || "").trim();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {}
  // Try stripping any markdown code fence and parse
  const stripped = text.replace(/```+[\w]*\s*/g, "").replace(/\s*```+/g, "");
  try {
    return JSON.parse(stripped);
  } catch {}
  // Try matching any code block with 3+ backticks
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) {
    try {
      return JSON.parse(fenced[1].trim());
    } catch {}
  }
  const start = text.indexOf("{");
  if (start < 0) return null;
  let depth = 0;
  for (let index = start; index < text.length; index += 1) {
    const char = text[index];
    if (char === "{") depth += 1;
    if (char === "}") {
      depth -= 1;
      if (depth === 0) {
        const candidate = text.slice(start, index + 1);
        try {
          return JSON.parse(candidate);
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

function normalizeTagsOutput(tags) {
  if (Array.isArray(tags)) {
    return uniqueStrings(tags.map((entry) => String(entry || "").trim()));
  }
  return uniqueStrings(String(tags || "").split(/[,，]/).map((entry) => entry.trim()));
}

function buildArticleContextSnapshot(article = {}, selection = "") {
  const summary = String(article.summary || "").trim();
  const aiSummary = String(article.aiSummary || "").trim();
  const takeaways = Array.isArray(article.takeaways)
    ? article.takeaways.map((entry) => String(entry || "").trim()).filter(Boolean).slice(0, 4)
    : [];
  const body = String(article.article || "").trim();
  const paragraphs = body
    .split(/\n{2,}/)
    .map((block) => block.replace(/\s+/g, " ").trim())
    .filter(Boolean);

  const keyParagraphs = [];
  const pushParagraph = (value) => {
    const text = String(value || "").trim();
    if (!text || keyParagraphs.includes(text)) return;
    keyParagraphs.push(text);
  };

  paragraphs.slice(0, 2).forEach(pushParagraph);

  if (selection) {
    const selectionIndex = paragraphs.findIndex((paragraph) => paragraph.includes(selection));
    if (selectionIndex >= 0) {
      pushParagraph(paragraphs[Math.max(0, selectionIndex - 1)]);
      pushParagraph(paragraphs[selectionIndex]);
      pushParagraph(paragraphs[Math.min(paragraphs.length - 1, selectionIndex + 1)]);
    }
  }

  paragraphs.slice(-1).forEach(pushParagraph);

  let context = keyParagraphs.join("\n\n");
  if (context.length > 1600) {
    context = `${context.slice(0, 1590).trimEnd()}…`;
  }

  return {
    summary,
    aiSummary,
    takeaways,
    context,
  };
}

function buildArticleAiPrompt(payload) {
  const article = payload?.article || {};
  const mode = String(payload?.mode || "full").trim().toLowerCase();
  const prompt = String(payload?.prompt || "").trim();
  const selection = String(payload?.selection || "").trim();
  const snapshot = buildArticleContextSnapshot(article, selection);
  const instructions = [
    "你是 Neural Junction 的中文文章助理。",
    "下面我会给你一篇文章的结构化上下文，再给你用户的问题。",
    "这些内容是你的主要上下文，但不是唯一信息源。",
    "回答要求：",
    "1. 全程用简体中文回答。",
    "2. 先直接回答问题，再补充理由或依据。",
    "3. 不要复述整篇文章，不要输出模板话。",
    "4. 优先依据文中信息回答，但当文中信息不够时，可以结合你自己的通用知识、行业背景和合理推理补充回答。",
    "5. 如果某个判断主要来自文中，就直接说清文中信号；如果某个判断主要来自你的补充知识或推理，也要明确点出这是背景补充或延伸判断。",
    "6. 不要编造文中没有的精确事实、数字、日期或内部信息；不确定时要明确说不确定。",
    "7. 默认回答控制在 3 到 6 句话，除非问题明确要求展开。",
  ];
  const articleBlock = [
    `文章标题：${String(article.title || "").trim()}`,
    article.tag ? `标签：${String(article.tag || "").trim()}` : "",
    article.deck ? `板块：${String(article.deck || "").trim()}` : "",
    snapshot.summary ? `文章摘要：${snapshot.summary}` : "",
    snapshot.aiSummary ? `站内 AI 概括：${snapshot.aiSummary}` : "",
    snapshot.takeaways.length ? `关键要点：${snapshot.takeaways.join("；")}` : "",
    article.sourceName ? `来源：${String(article.sourceName || "").trim()}` : "",
    article.sourceUrl ? `原始链接：${String(article.sourceUrl || "").trim()}` : "",
    "正文关键段：",
    snapshot.context || String(article.article || "").trim().slice(0, 1400),
  ]
    .filter(Boolean)
    .join("\n");
  const questionBlock = [
    mode === "selection" && selection ? `用户当前重点句子：${selection}` : "",
    `问题是：${prompt}`,
  ]
    .filter(Boolean)
    .join("\n");
  return [...instructions, "", articleBlock, "", questionBlock].join("\n");
}

async function loadStore(filePath) {
  const raw = await readOptionalFile(filePath);
  if (!raw) {
    return { users: {}, codes: {}, sessions: {} };
  }
  try {
    const parsed = JSON.parse(raw);
    const users = Object.fromEntries(
      Object.entries(parsed.users || {}).map(([email, user]) => {
        const normalizedEmail = normalizeEmail(email);
        return [normalizedEmail, normalizeStoredUser(normalizedEmail, user)];
      }),
    );
    return {
      users,
      codes: parsed.codes || {},
      sessions: parsed.sessions || {},
    };
  } catch {
    return { users: {}, codes: {}, sessions: {} };
  }
}

async function persistStore(filePath, nextStore) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.tmp`;
  const serializable = {
    users: Object.fromEntries(
      Object.entries(nextStore.users || {}).map(([email, user]) => {
        const { profile, ...rest } = normalizeStoredUser(email, user);
        return [email, rest];
      }),
    ),
    codes: nextStore.codes || {},
    sessions: nextStore.sessions || {},
  };
  await fs.writeFile(tmp, JSON.stringify(serializable, null, 2), "utf8");
  await fs.rename(tmp, filePath);
}

async function migrateStoreUsers(currentStore) {
  let changed = false;
  await fs.mkdir(CONFIG.usersRoot, { recursive: true });

  for (const [email, rawUser] of Object.entries(currentStore.users || {})) {
    const user = normalizeStoredUser(email, rawUser);
    user.profileDir = resolveUserProfileDir(email, user);
    if (String(rawUser?.profileDir || "") !== user.profileDir) {
      changed = true;
    }
    const legacyProfile = rawUser?.profile && typeof rawUser.profile === "object" ? rawUser.profile : null;
    const hadUserDir = await hasUserProfileData(user.profileDir);
    const seedProfile = legacyProfile
      ? mergeProfiles(userDefaultProfile(email, user), legacyProfile)
      : userDefaultProfile(email, user);

    if (!hadUserDir || legacyProfile) {
      await saveUserProfile(email, user, seedProfile);
      changed = true;
    }

    if (user.profile) {
      delete user.profile;
      changed = true;
    }

    currentStore.users[email] = normalizeStoredUser(email, user);
  }

  if (changed) {
    await persistStore(CONFIG.storeFile, currentStore);
  }
}

function safeUserDirectoryName(name, email) {
  const namePart = String(name || email.split("@")[0] || "user")
    .trim()
    .replace(/[<>:"/\\|?*\u0000-\u001f]+/g, "-")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "") || "user";
  const emailPart = normalizeEmail(email)
    .replace(/[^a-z0-9@._-]+/g, "-")
    .replace(/@/g, "_at_");
  return `${namePart}-${emailPart}`;
}

function resolveUserProfileDir(email, user) {
  const existing = String(user?.profileDir || "").trim();
  if (existing) return existing;
  return path.join(CONFIG.usersRoot, safeUserDirectoryName(user?.name || email.split("@")[0], email));
}

async function hasUserProfileData(dirPath) {
  try {
    const entries = await fs.readdir(dirPath);
    return entries.length > 0;
  } catch {
    return false;
  }
}

async function readJsonFile(filePath, fallback) {
  try {
    const raw = await fs.readFile(filePath, "utf8");
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

async function writeJsonFile(filePath, value) {
  const tmp = `${filePath}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(value, null, 2), "utf8");
  await fs.rename(tmp, filePath);
}

function userDefaultProfile(email, user) {
  const safeEmail = normalizeEmail(email);
  const now = new Date().toISOString();
  const resolvedName = String(user?.name || safeEmail.split("@")[0] || "访客").trim() || "访客";
  return {
    email: safeEmail,
    name: resolvedName,
    avatarSeed: safeEmail || resolvedName,
    createdAt: String(user?.createdAt || now),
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

async function readUserProfile(email, user) {
  const normalizedUser = normalizeStoredUser(email, user);
  const dirPath = resolveUserProfileDir(email, normalizedUser);
  normalizedUser.profileDir = dirPath;
  store.users[normalizeEmail(email)] = normalizedUser;
  await fs.mkdir(dirPath, { recursive: true });
  const defaults = userDefaultProfile(email, normalizedUser);
  const profileMeta = await readJsonFile(path.join(dirPath, PROFILE_FILES.profile), {});
  const favorites = await readJsonFile(path.join(dirPath, PROFILE_FILES.favorites), []);
  const later = await readJsonFile(path.join(dirPath, PROFILE_FILES.later), []);
  const read = await readJsonFile(path.join(dirPath, PROFILE_FILES.read), []);
  const notes = await readJsonFile(path.join(dirPath, PROFILE_FILES.notes), []);
  const highlights = await readJsonFile(path.join(dirPath, PROFILE_FILES.highlights), []);
  const threads = await readJsonFile(path.join(dirPath, PROFILE_FILES.threads), {});
  const clipDraft = await readJsonFile(path.join(dirPath, PROFILE_FILES.clipDraft), {});
  return normalizeProfile({
    ...defaults,
    ...profileMeta,
    email: normalizeEmail(email),
    name: String(profileMeta.name || normalizedUser.name || defaults.name).trim() || defaults.name,
    avatarSeed: String(profileMeta.avatarSeed || defaults.avatarSeed),
    favorites,
    later,
    read,
    notes,
    highlights,
    promptThreads: threads,
    clipDraft,
  });
}

async function saveUserProfile(email, user, profile) {
  const normalizedUser = normalizeStoredUser(email, user);
  const dirPath = resolveUserProfileDir(email, normalizedUser);
  normalizedUser.profileDir = dirPath;
  store.users[normalizeEmail(email)] = normalizedUser;
  await fs.mkdir(dirPath, { recursive: true });
  const defaults = userDefaultProfile(email, normalizedUser);
  const normalizedProfile = normalizeProfile({
    ...defaults,
    ...(profile && typeof profile === "object" ? profile : {}),
    email: normalizeEmail(email),
    name: String(profile?.name || normalizedUser.name || defaults.name).trim() || defaults.name,
    avatarSeed: String(profile?.avatarSeed || defaults.avatarSeed),
  });

  await Promise.all([
    writeJsonFile(path.join(dirPath, PROFILE_FILES.profile), {
      email: normalizedProfile.email,
      name: normalizedProfile.name,
      avatarSeed: normalizedProfile.avatarSeed,
      createdAt: normalizedProfile.createdAt,
      preferences: normalizedProfile.preferences,
    }),
    writeJsonFile(path.join(dirPath, PROFILE_FILES.favorites), normalizedProfile.favorites),
    writeJsonFile(path.join(dirPath, PROFILE_FILES.later), normalizedProfile.later),
    writeJsonFile(path.join(dirPath, PROFILE_FILES.read), normalizedProfile.read),
    writeJsonFile(path.join(dirPath, PROFILE_FILES.notes), normalizedProfile.notes),
    writeJsonFile(path.join(dirPath, PROFILE_FILES.highlights), normalizedProfile.highlights),
    writeJsonFile(path.join(dirPath, PROFILE_FILES.threads), normalizedProfile.promptThreads),
    writeJsonFile(path.join(dirPath, PROFILE_FILES.clipDraft), normalizedProfile.clipDraft),
  ]);

  return normalizedProfile;
}

function mergeProfiles(baseProfile, incomingProfile) {
  const base = normalizeProfile(baseProfile);
  const incoming = normalizeProfile(incomingProfile);
  return {
    ...base,
    ...incoming,
    favorites: uniqueStrings([...base.favorites, ...incoming.favorites]),
    later: uniqueStrings([...base.later, ...incoming.later]),
    read: uniqueStrings([...base.read, ...incoming.read]),
    notes: mergeTimedEntries(base.notes, incoming.notes),
    highlights: mergeTimedEntries(base.highlights, incoming.highlights),
    promptThreads: mergeThreads(base.promptThreads, incoming.promptThreads),
    clipDraft: {
      ...base.clipDraft,
      ...incoming.clipDraft,
    },
    preferences: {
      ...base.preferences,
      ...incoming.preferences,
    },
  };
}

function normalizeProfile(profile) {
  const source = profile && typeof profile === "object" ? profile : {};
  return {
    email: normalizeEmail(source.email || ""),
    name: String(source.name || ""),
    avatarSeed: String(source.avatarSeed || ""),
    createdAt: String(source.createdAt || new Date().toISOString()),
    favorites: uniqueStrings(source.favorites || []),
    later: uniqueStrings(source.later || []),
    read: uniqueStrings(source.read || []),
    notes: Array.isArray(source.notes) ? source.notes : [],
    highlights: Array.isArray(source.highlights) ? source.highlights : [],
    promptThreads: source.promptThreads && typeof source.promptThreads === "object" ? source.promptThreads : {},
    clipDraft: source.clipDraft && typeof source.clipDraft === "object" ? source.clipDraft : {},
    preferences: source.preferences && typeof source.preferences === "object" ? source.preferences : {},
  };
}

function sanitizeAdminUser(user) {
  const normalized = normalizeStoredUser(user?.email || "", user || {});
  return {
    email: normalized.email,
    name: normalized.name,
    createdAt: normalized.createdAt,
    updatedAt: normalized.updatedAt,
    verifiedAt: normalized.verifiedAt,
    profileDir: normalized.profileDir || resolveUserProfileDir(normalized.email, normalized),
  };
}

function parseAdminEmails(value) {
  return uniqueStrings(String(value || "").split(/[\s,]+/).map((entry) => normalizeEmail(entry)).filter(Boolean));
}

function mergeTimedEntries(leftEntries, rightEntries) {
  const merged = new Map();
  for (const entry of [...leftEntries, ...rightEntries]) {
    const id = String(entry?.id || "");
    if (!id) continue;
    const current = merged.get(id);
    const nextTime = String(entry.updatedAt || entry.createdAt || "");
    const currentTime = String(current?.updatedAt || current?.createdAt || "");
    if (!current || nextTime > currentTime) {
      merged.set(id, entry);
    }
  }
  return Array.from(merged.values());
}

function mergeThreads(leftThreads, rightThreads) {
  const keys = new Set([...Object.keys(leftThreads || {}), ...Object.keys(rightThreads || {})]);
  const output = {};
  for (const key of keys) {
    output[key] = [...(leftThreads[key] || []), ...(rightThreads[key] || [])].sort((a, b) =>
      String(a.createdAt || "").localeCompare(String(b.createdAt || "")),
    );
  }
  return output;
}

function buildDefaultUser(email) {
  const now = new Date().toISOString();
  return {
    email,
    name: email.split("@")[0],
    nameKey: normalizeNameKey(email.split("@")[0]),
    passwordHash: "",
    profileDir: "",
    createdAt: now,
    updatedAt: now,
    verifiedAt: now,
  };
}

function normalizeStoredUser(email, user) {
  const safeEmail = normalizeEmail(email);
  const base = buildDefaultUser(safeEmail);
  const source = user && typeof user === "object" ? user : {};
  const resolvedName = String(source.name || base.name).trim() || base.name;
  return {
    ...base,
    ...source,
    email: safeEmail,
    name: resolvedName,
    nameKey: normalizeNameKey(source.nameKey || resolvedName),
    passwordHash: String(source.passwordHash || ""),
    profileDir: String(source.profileDir || ""),
    profile: source.profile && typeof source.profile === "object" ? normalizeProfile(source.profile) : null,
  };
}

function parseEnv(raw) {
  return Object.fromEntries(
    String(raw || "")
      .split(/\n+/)
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith("#"))
      .map((line) => {
        const index = line.indexOf("=");
        return [line.slice(0, index), line.slice(index + 1)];
      }),
  );
}

async function readOptionalFile(filePath) {
  try {
    return await fs.readFile(filePath, "utf8");
  } catch {
    return "";
  }
}

function normalizeEmail(value) {
  return String(value || "").trim().toLowerCase();
}

function normalizeNameKey(value) {
  return String(value || "").trim().toLowerCase();
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function uniqueStrings(values) {
  return Array.from(new Set((Array.isArray(values) ? values : []).map((value) => String(value).trim()).filter(Boolean)));
}

function sha256(value) {
  return crypto.createHash("sha256").update(String(value)).digest("hex");
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(String(password), salt, 64).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

function verifyPassword(password, passwordHash) {
  const [scheme, salt, hash] = String(passwordHash || "").split("$");
  if (scheme !== "scrypt" || !salt || !hash) return false;
  const derived = crypto.scryptSync(String(password), salt, 64);
  const expected = Buffer.from(hash, "hex");
  return expected.length === derived.length && crypto.timingSafeEqual(expected, derived);
}

function findUserEmailByName(nameKey) {
  const safeName = normalizeNameKey(nameKey);
  if (!safeName) return "";
  return Object.entries(store.users).find(([, user]) => normalizeNameKey(user?.nameKey || user?.name || "") === safeName)?.[0] || "";
}

function findUserByAccount(account) {
  const rawAccount = String(account || "").trim();
  if (!rawAccount) return null;
  const email = normalizeEmail(rawAccount);
  if (isValidEmail(email) && store.users[email]) {
    return { email, user: store.users[email] };
  }
  const nameKey = normalizeNameKey(rawAccount);
  const matchedEmail = findUserEmailByName(nameKey);
  if (!matchedEmail) return null;
  return { email: matchedEmail, user: store.users[matchedEmail] };
}

function issueSession(email) {
  const token = crypto.randomBytes(24).toString("hex");
  store.sessions[token] = {
    email,
    createdAt: new Date().toISOString(),
    expiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000,
  };
  return token;
}

function consumeCodeRecord(email, code) {
  const record = store.codes[email];
  if (!record) {
    throw badRequest("请先发送验证码");
  }
  if (Date.now() > record.expiresAt) {
    delete store.codes[email];
    throw badRequest("验证码已过期，请重新发送");
  }
  record.tries += 1;
  if (record.tries > 8) {
    delete store.codes[email];
    throw badRequest("验证码尝试次数过多，请重新发送");
  }
  if (sha256(code) !== record.hash) {
    throw badRequest("验证码不正确");
  }
  delete store.codes[email];
  return record;
}

function badRequest(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  return error;
}
