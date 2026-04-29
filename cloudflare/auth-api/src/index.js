import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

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

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const CODE_TTL_MS = 10 * 60 * 1000;
const CODE_RESEND_INTERVAL_MS = 60 * 1000;
const MAX_CODE_TRIES = 8;
const EXTERNAL_TOKEN_PREFIX = "njx_";
const JSON_CONTENT_TYPE = { "content-type": "application/json; charset=utf-8" };
const HTML_CONTENT_TYPE = { "content-type": "text/html; charset=utf-8" };
const DOUYIN_MOBILE_USER_AGENT =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) EdgiOS/121.0.2277.107 Version/17.0 Mobile/15E148 Safari/604.1";

export default {
  async fetch(request, env, ctx) {
    try {
      const url = new URL(request.url);
      const host = String(url.hostname || "").trim().toLowerCase();
      const pathname = url.pathname.replace(/\/+$/, "") || "/";

      if (host === "www.njai.tech") {
        return Response.redirect(`${String(env.PUBLIC_SITE_ORIGIN || "https://njai.tech").replace(/\/$/, "")}${url.pathname}${url.search}`, 301);
      }

      if (host === "njai.tech") {
        if (pathname === "/doc" || pathname === "/docs" || pathname === "/api" || pathname.startsWith("/api/")) {
          return redirectToApiHost(url, env);
        }
        return await proxyPublicSite(request, env, url);
      }

      if (host === "admin.njai.tech") {
        if (pathname === "/doc" || pathname === "/docs" || pathname === "/api" || pathname.startsWith("/api/")) {
          return redirectToApiHost(url, env);
        }
        return await proxyAdminSite(request, env, url);
      }

      if (request.method === "OPTIONS") {
        return withCors(new Response(null, { status: 204 }), request, env);
      }

      if ((request.method === "GET" || request.method === "HEAD") && pathname === "/") {
        return Response.redirect(`${resolvePublicApiOrigin(env)}/doc`, 302);
      }

      if ((request.method === "GET" || request.method === "HEAD") && (pathname === "/doc" || pathname === "/docs")) {
        if (request.method === "HEAD") {
          return html("", 200, request, env);
        }
        return html(renderApiDocsPage(env), 200, request, env);
      }

      if (request.method === "GET" && pathname === "/api/health") {
        return json(
          {
            ok: true,
            relayAvailable: Boolean(env.MAIL_RELAY_URL && env.MAIL_RELAY_SECRET),
            videoFetchServiceAvailable: Boolean(env.VIDEO_FETCH_SERVICE_URL && env.VIDEO_FETCH_SERVICE_SECRET),
            usingR2: Boolean(env.PROFILES_BUCKET),
            publicSite: env.PUBLIC_SITE_ORIGIN || "",
            mailMode: resolveMailMode(env),
            extractModes: {
              web: "cloud",
              wechat: "cloud",
              uploadMedia: "cloud",
              douyin: resolveDouyinExtractMode(env),
              bilibili: "cloud",
            },
          },
          200,
          request,
          env,
        );
      }

      if (request.method === "POST" && pathname === "/api/auth/request-code") {
        const body = await parseJson(request);
        return await handleRequestCode(body, request, env);
      }

      if (request.method === "POST" && pathname === "/api/extract-article") {
        const body = await parseJson(request);
        return await handleExtractArticle(body, request, env);
      }

      if (request.method === "POST" && pathname === "/api/transcribe-media") {
        await requireSession(request, env);
        return await handleTranscribeMedia(request, env);
      }

      if (request.method === "POST" && pathname === "/api/article-ai") {
        const body = await parseJson(request);
        return await handleArticleAI(body, request, env);
      }

      if (request.method === "POST" && pathname === "/api/clip-ai-draft") {
        const body = await parseJson(request);
        return await handleClipAIDraft(body, request, env);
      }

      if (request.method === "POST" && pathname === "/api/auth/register") {
        const body = await parseJson(request);
        return await handleRegister(body, request, env);
      }

      if (request.method === "POST" && pathname === "/api/auth/login") {
        const body = await parseJson(request);
        return await handleLogin(body, request, env);
      }

      if (request.method === "POST" && pathname === "/api/auth/verify-code") {
        const body = await parseJson(request);
        return await handleVerifyCode(body, request, env);
      }

      if (request.method === "POST" && pathname === "/api/auth/logout") {
        const session = await requireSession(request, env);
        await env.DB.prepare("DELETE FROM sessions WHERE token = ?").bind(session.token).run();
        return json({ ok: true }, 200, request, env);
      }

      if (request.method === "GET" && pathname === "/api/sync/profile") {
        const session = await requireSession(request, env);
        const user = await getUserByEmail(env, session.email);
        const profile = await readUserProfile(env, session.email, user);
        return json(
          {
            ok: true,
            email: session.email,
            profile,
            updatedAt: user?.updated_at || user?.created_at || profile.createdAt,
          },
          200,
          request,
          env,
        );
      }

      if (request.method === "POST" && pathname === "/api/sync/profile") {
        const session = await requireSession(request, env);
        const body = await parseJson(request);
        if (!body?.profile || typeof body.profile !== "object") {
          throw new HttpError("缺少 profile", 400);
        }
        const existingUser = (await getUserByEmail(env, session.email)) || buildDefaultUser(session.email);
        const profile = await saveUserProfile(env, session.email, existingUser, body.profile);
        await env.DB
          .prepare("UPDATE users SET updated_at = ? WHERE email = ?")
          .bind(new Date().toISOString(), session.email)
          .run();
        const refreshedUser = await getUserByEmail(env, session.email);
        return json(
          {
            ok: true,
            profile,
            updatedAt: refreshedUser?.updated_at || new Date().toISOString(),
          },
          200,
          request,
          env,
        );
      }

      if (request.method === "GET" && pathname === "/api/admin/users") {
        const session = await requireAdminSession(request, env);
        const users = await listAdminUsers(env);
        return json({ ok: true, email: session.email, users }, 200, request, env);
      }

      if (request.method === "GET" && pathname === "/api/admin/external-tokens") {
        await requireAdminSession(request, env);
        const tokens = await listExternalApiTokens(env);
        return json({ ok: true, tokens }, 200, request, env);
      }

      if (request.method === "POST" && pathname === "/api/admin/external-tokens") {
        await requireAdminSession(request, env);
        const body = await parseJson(request);
        const token = await createExternalApiToken(env, body);
        return json({ ok: true, token }, 200, request, env);
      }

      if (request.method === "DELETE" && pathname === "/api/admin/external-tokens") {
        await requireAdminSession(request, env);
        const tokenHash = String(url.searchParams.get("tokenHash") || "").trim();
        await deleteExternalApiToken(env, tokenHash);
        return json({ ok: true }, 200, request, env);
      }

      if (request.method === "GET" && pathname === "/api/external/capabilities") {
        return json(buildExternalCapabilities(env), 200, request, env);
      }

      if (request.method === "POST" && pathname === "/api/external/extract-article") {
        await requireExternalApiToken(request, env, "extract");
        const body = await parseJson(request);
        return await handleExtractArticle(body, request, env);
      }

      if (request.method === "POST" && pathname === "/api/external/transcribe-media") {
        await requireExternalApiToken(request, env, "transcribe");
        return await handleTranscribeMedia(request, env);
      }

      if (request.method === "POST" && pathname === "/api/admin/users") {
        await requireAdminSession(request, env);
        const body = await parseJson(request);
        const user = await createAdminUser(env, body);
        return json({ ok: true, user }, 200, request, env);
      }

      if (request.method === "PATCH" && pathname === "/api/admin/users") {
        await requireAdminSession(request, env);
        const body = await parseJson(request);
        const user = await updateAdminUser(env, body);
        return json({ ok: true, user }, 200, request, env);
      }

      if (request.method === "DELETE" && pathname === "/api/admin/users") {
        const session = await requireAdminSession(request, env);
        const email = normalizeEmail(url.searchParams.get("email") || "");
        await deleteAdminUser(env, email, session.email);
        return json({ ok: true }, 200, request, env);
      }

      return json({ error: "Not Found" }, 404, request, env);
    } catch (error) {
      const status = Number(error?.status || 500);
      const message = error instanceof HttpError ? error.message : error?.message || "服务异常";
      return json({ error: message }, status, request, env);
    }
  },
};

async function proxyPublicSite(request, env, url) {
  const origin = String(env.SITE_PROXY_ORIGIN || "https://neuraljunction.pages.dev").replace(/\/$/, "");
  const target = new URL(`${origin}${url.pathname}${url.search}`);
  const proxied = new Request(target.toString(), request);
  const response = await fetch(proxied);
  const headers = new Headers(response.headers);
  headers.set("x-neural-public-origin", origin);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

async function proxyAdminSite(request, env, url) {
  const origin = String(env.SITE_PROXY_ORIGIN || "https://neuraljunction.pages.dev").replace(/\/$/, "");
  const pathname = url.pathname === "/" ? "/admin" : url.pathname;
  const target = new URL(`${origin}${pathname}${url.search}`);
  const proxied = new Request(target.toString(), request);
  const response = await fetch(proxied);
  const headers = new Headers(response.headers);
  headers.set("x-neural-public-origin", origin);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

async function handleRequestCode(body, request, env) {
  const email = normalizeEmail(body?.email);
  const name = String(body?.name || "").trim();
  const scene = String(body?.scene || "register").trim().toLowerCase();
  if (!isValidEmail(email)) {
    throw new HttpError("请输入有效邮箱", 400);
  }

  const existingUser = await getUserByEmail(env, email);
  if (scene === "register" && existingUser?.password_hash) {
    throw new HttpError("这个邮箱已经注册过了", 400);
  }

  const current = await env.DB
    .prepare("SELECT sent_at FROM verification_codes WHERE email = ?")
    .bind(email)
    .first();
  if (current?.sent_at && Date.now() - Number(current.sent_at) < CODE_RESEND_INTERVAL_MS) {
    throw new HttpError("验证码发送过于频繁，请稍后再试", 429);
  }

  const code = String(Math.floor(100000 + Math.random() * 900000));
  const sentAt = Date.now();
  const expiresAt = sentAt + CODE_TTL_MS;

  await env.DB
    .prepare(
      "INSERT OR REPLACE INTO verification_codes (email, scene, name, code_hash, sent_at, expires_at, tries) VALUES (?, ?, ?, ?, ?, ?, 0)",
    )
    .bind(email, scene, name, sha256(code), sentAt, expiresAt)
    .run();

  try {
    await sendVerificationMail(env, { email, name, scene, code });
  } catch (error) {
    await env.DB.prepare("DELETE FROM verification_codes WHERE email = ?").bind(email).run();
    throw error;
  }

  return json({ ok: true, expiresInMinutes: 10 }, 200, request, env);
}

async function handleExtractArticle(body, request, env) {
  const sourceInput = String(body?.url || body?.input || "").trim();
  const sourceUrl = extractFirstHttpUrl(sourceInput) || sourceInput;
  if (!isSupportedArticleInput(sourceInput, sourceUrl)) {
    throw new HttpError("请输入有效链接，或直接粘贴带链接的分享文案", 400);
  }

  if (isDouyinInput(sourceInput, sourceUrl)) {
    let lastError = null;

    try {
      const result = await extractDouyinInWorker(sourceInput, env);
      return json(result, 200, request, env);
    } catch (error) {
      lastError = error;
    }

    if (String(env.VIDEO_FETCH_SERVICE_URL || "").trim()) {
      try {
        const result = await extractDouyinViaVideoService(sourceInput, env);
        return json(result, 200, request, env);
      } catch (error) {
        lastError = error;
      }
    }

    // 当 Worker 提取失败时（如长视频超时），转发到 relay 服务器处理
    if (String(env.MAIL_RELAY_URL || "").trim()) {
      try {
        const result = await forwardExtractArticleToRelay(sourceInput, sourceUrl, env);
        return json(result, 200, request, env);
      } catch (error) {
        lastError = error;
      }
    }

    throw new HttpError(lastError?.message || "抖音内容提取暂不可用，请稍后再试", lastError?.status || 503);
  }

  if (isBilibiliInput(sourceInput, sourceUrl)) {
    let lastError = null;
    try {
      const result = await extractBilibiliInWorker(sourceInput, sourceUrl, env);
      return json(result, 200, request, env);
    } catch (error) {
      lastError = error;
    }

    // 当 Worker 提取失败时，转发到 relay 服务器处理
    if (String(env.MAIL_RELAY_URL || "").trim()) {
      try {
        const result = await forwardExtractArticleToRelay(sourceInput, sourceUrl, env);
        return json(result, 200, request, env);
      } catch (error) {
        lastError = error;
      }
    }

    throw new HttpError(lastError?.message || "B站内容提取暂不可用，请稍后再试", lastError?.status || 503);
  }

  const workerEligible = canExtractInWorker(sourceInput, sourceUrl);
  if (workerEligible) {
    try {
      const cloudResult = await extractArticleInWorker(sourceInput, sourceUrl, env);
      return json(cloudResult, 200, request, env);
    } catch (error) {
      throw new HttpError(error?.message || "云端正文提取暂不可用，请稍后再试", error?.status || 503);
    }
  }

  const relayUrl = String(env.MAIL_RELAY_URL || "").trim();
  if (!relayUrl) {
    throw new HttpError("正文提取暂不可用，请稍后再试", 503);
  }

  const data = await forwardExtractArticleToRelay(sourceInput, sourceUrl, env);
  return json(data, 200, request, env);
}

async function handleTranscribeMedia(request, env) {
  const contentType = String(request.headers.get("content-type") || "").trim();
  if (!/multipart\/form-data/i.test(contentType)) {
    throw new HttpError("请使用文件表单上传音频或视频", 400);
  }

  const siliconflowApiKey = String(env.SILICONFLOW_API_KEY || "").trim();
  if (siliconflowApiKey) {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      throw new HttpError("请先选择音频或视频文件", 400);
    }

    const originalName = String(file.name || "upload.bin").trim() || "upload.bin";
    const mediaKind = inferUploadedMediaKind(file);
    const title = buildUploadedMediaTitle(originalName, mediaKind);
    const uploadedAt = new Date().toISOString();
    const objectKey = buildMediaObjectKey(originalName, mediaKind, uploadedAt);

    if (env.MEDIA_BUCKET) {
      await env.MEDIA_BUCKET.put(objectKey, await file.arrayBuffer(), {
        httpMetadata: {
          contentType: String(file.type || "application/octet-stream"),
        },
        customMetadata: {
          uploadedAt,
          mediaKind,
          originalName,
        },
      });
    }

    const transcript = await transcribeUploadedFileInWorker(env, file);
    const payload = {
      ok: true,
      title,
      content: buildCloudTranscriptionContent(transcript, originalName, mediaKind),
      sourceName: mediaKind === "video" ? "云端上传视频" : "云端上传录音",
      sourceUrl: "",
      publishedAt: "",
      tool: "cloud-siliconflow-asr",
      mediaType: mediaKind === "video" ? "video-upload" : "audio-upload",
      storage: env.MEDIA_BUCKET
        ? {
            bucket: "neuraljunction-media",
            objectKey,
            uploadedAt,
          }
        : null,
    };

    if (env.MEDIA_BUCKET) {
      await env.MEDIA_BUCKET.put(
        objectKey.replace(/\.[^.]+$/u, ".transcript.json"),
        JSON.stringify(
          {
            title,
            transcript,
            uploadedAt,
            mediaKind,
            originalName,
          },
          null,
          2,
        ),
        {
          httpMetadata: { contentType: "application/json; charset=utf-8" },
        },
      );
    }

    return json(payload, 200, request, env);
  }

  const relayUrl = String(env.MAIL_RELAY_URL || "").trim();
  if (!relayUrl) {
    throw new HttpError("音频/视频转写暂不可用，请稍后再试", 503);
  }

  const endpoint = `${relayUrl.replace(/\/$/, "")}/api/transcribe-media`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "x-neural-relay-secret": String(env.MAIL_RELAY_SECRET || "").trim(),
      "content-type": contentType,
    },
    body: request.body,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new HttpError(data.error || data.message || "音频/视频转写失败", response.status || 500);
  }
  return json(data, 200, request, env);
}

function buildExternalCapabilities(env) {
  const apiBase = resolvePublicApiOrigin(env);
  return {
    ok: true,
    service: "Neural Junction Extract API",
    auth: {
      type: "bearer",
      prefix: EXTERNAL_TOKEN_PREFIX,
      admin: String(env.PUBLIC_ADMIN_ORIGIN || "https://admin.njai.tech"),
    },
    endpoints: {
      extractArticle: {
        method: "POST",
        url: `${apiBase}/api/external/extract-article`,
        body: { input: "公众号链接 / 抖音分享文案 / B站分享文案 / 网页链接" },
      },
      transcribeMedia: {
        method: "POST",
        url: `${apiBase}/api/external/transcribe-media`,
        contentType: "multipart/form-data",
        field: "file",
      },
    },
    support: {
      articleExtraction: ["wechat", "douyin", "bilibili", "generic-web"],
      mediaTranscription: ["audio-upload", "video-upload"],
    },
    docs: `${apiBase}/doc`,
    publicSite: String(env.PUBLIC_SITE_ORIGIN || "https://njai.tech"),
  };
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

function isDouyinInput(rawInput, extractedUrl) {
  const combined = `${String(rawInput || "")} ${String(extractedUrl || "")}`;
  return /(v\.douyin\.com|douyin\.com\/(?:video|note)|iesdouyin\.com)/i.test(combined);
}

function canExtractInWorker(rawInput, extractedUrl) {
  const combined = `${String(rawInput || "")} ${String(extractedUrl || "")}`;
  if (isDouyinInput(rawInput, extractedUrl)) {
    return false;
  }
  return /mp\.weixin\.qq\.com|https?:\/\//i.test(combined);
}

function isBilibiliInput(rawInput, extractedUrl) {
  const combined = `${String(rawInput || "")} ${String(extractedUrl || "")}`;
  return /(bilibili\.com\/video|b23\.tv\/|BV[a-zA-Z0-9]+)/i.test(combined);
}

async function extractArticleInWorker(rawInput, extractedUrl, env) {
  const sourceUrl = normalizeExtractionUrl(extractedUrl || rawInput);
  const tavilyResult = await extractArticleViaTavily(sourceUrl, env).catch(() => null);
  if (tavilyResult?.content) {
    return tavilyResult;
  }
  try {
    const response = await fetch(sourceUrl, {
      headers: {
        "user-agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36",
        accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "accept-language": "zh-CN,zh;q=0.9,en;q=0.7",
      },
      redirect: "follow",
    });
    const finalUrl = normalizeExtractionUrl(response.url || sourceUrl);
    const html = await response.text();
    if (!String(html || "").trim()) {
      throw new Error(`fetch:${response.status || 0}:empty`);
    }
    const extracted = /mp\.weixin\.qq\.com/i.test(finalUrl)
      ? extractWechatHtml(finalUrl, html)
      : extractGenericHtml(finalUrl, html);
    if (!String(extracted.content || "").trim()) {
      throw new Error("empty-content");
    }
    return extracted;
  } catch {
    return await extractArticleViaReader(sourceUrl);
  }
}

async function extractBilibiliInWorker(rawInput, extractedUrl, env) {
  const detectedUrl = extractFirstHttpUrl(rawInput);
  const initialRef = normalizeExtractionUrl(detectedUrl || extractedUrl || rawInput);
  const resolvedUrl = initialRef ? normalizeExtractionUrl(await resolveFinalUrlInWorker(initialRef).catch(() => initialRef)) : initialRef;
  const bvid = extractBilibiliBvid(rawInput) || extractBilibiliBvid(resolvedUrl) || extractBilibiliBvid(initialRef);
  if (!bvid) {
    throw new HttpError("没有在分享文案里识别到 B 站链接", 400);
  }

  const sourceUrl = `https://www.bilibili.com/video/${bvid}`;
  const headers = bilibiliHeaders(sourceUrl);
  const viewResponse = await fetch(`https://api.bilibili.com/x/web-interface/view?bvid=${encodeURIComponent(bvid)}`, {
    headers,
  });
  const viewPayload = await viewResponse.json().catch(() => ({}));
  if (!viewResponse.ok || Number(viewPayload?.code || 0) !== 0) {
    throw new HttpError("B站视频信息读取失败", 502);
  }
  const viewData = viewPayload?.data || {};
  const cid =
    String(viewData?.cid || "").trim()
    || String(viewData?.pages?.[0]?.cid || "").trim()
    || (await fetchBilibiliCid(bvid, headers));
  if (!cid) {
    throw new HttpError("B站视频分P信息读取失败", 502);
  }

  const subtitleText = await fetchBilibiliSubtitleText(bvid, cid, headers).catch(() => "");
  const transcript = subtitleText || (await fetchBilibiliAudioTranscript(env, bvid, cid, headers));
  const shareText = deriveBilibiliShareText(rawInput, sourceUrl);
  const title = buildBilibiliClipTitle({
    title: String(viewData?.title || "").trim(),
    shareText,
    description: String(viewData?.desc || "").trim(),
    transcript,
    bvid,
  });
  const sourceName = String(viewData?.owner?.name || "").trim() ? `B站 · ${String(viewData.owner.name).trim()}` : "B站视频";
  const content = [
    shareText ? `分享文案：${shareText}` : "",
    viewData?.desc ? `原视频简介：${String(viewData.desc).trim()}` : "",
    subtitleText ? "视频字幕：" : "视频转写：",
    transcript,
  ]
    .filter(Boolean)
    .join("\n\n")
    .slice(0, 24000);
  return {
    ok: true,
    title,
    content,
    sourceName,
    sourceUrl,
    publishedAt: normalizePublishedAt(String(viewData?.pubdate || "").trim()),
    tool: subtitleText ? "worker-bilibili-subtitle" : "worker-bilibili-audio-asr",
    mediaType: "bilibili-video",
  };
}

async function resolveFinalUrlInWorker(sourceUrl) {
  const response = await fetch(sourceUrl, {
    redirect: "follow",
    headers: {
      "user-agent": "Mozilla/5.0",
      referer: sourceUrl,
    },
  });
  return response.url || sourceUrl;
}

function bilibiliHeaders(sourceUrl) {
  return {
    "user-agent": "Mozilla/5.0",
    referer: sourceUrl,
    origin: "https://www.bilibili.com",
  };
}

function extractBilibiliBvid(value) {
  const text = String(value || "");
  const match = text.match(/BV[a-zA-Z0-9]{10}/);
  return match ? String(match[0]).trim() : "";
}

async function fetchBilibiliCid(bvid, headers) {
  const response = await fetch(`https://api.bilibili.com/x/player/pagelist?bvid=${encodeURIComponent(bvid)}&jsonp=jsonp`, {
    headers,
  });
  const payload = await response.json().catch(() => ({}));
  const cid = payload?.data?.[0]?.cid;
  return String(cid || "").trim();
}

async function fetchBilibiliSubtitleText(bvid, cid, headers) {
  const response = await fetch(`https://api.bilibili.com/x/player/v2?bvid=${encodeURIComponent(bvid)}&cid=${encodeURIComponent(cid)}`, {
    headers,
  });
  const payload = await response.json().catch(() => ({}));
  const subtitles = Array.isArray(payload?.data?.subtitle?.subtitles) ? payload.data.subtitle.subtitles : [];
  if (!subtitles.length) return "";

  const preferred = ["zh-CN", "zh-Hans", "zh-Hant", "ai-zh"];
  const target =
    preferred.find((lan) => subtitles.some((entry) => String(entry?.lan || "").toLowerCase() === lan.toLowerCase()))
    || subtitles.find((entry) => String(entry?.lan || "").toLowerCase().startsWith("zh"))
    || subtitles[0];
  if (!target?.subtitle_url) return "";

  const subtitleUrl = String(target.subtitle_url).startsWith("//")
    ? `https:${String(target.subtitle_url)}`
    : String(target.subtitle_url);
  const subtitleResponse = await fetch(subtitleUrl, { headers });
  const subtitlePayload = await subtitleResponse.json().catch(() => ({}));
  const body = Array.isArray(subtitlePayload?.body) ? subtitlePayload.body : [];
  return body
    .map((entry) => String(entry?.content || "").trim())
    .filter(Boolean)
    .join("\n")
    .trim();
}

async function fetchBilibiliAudioTranscript(env, bvid, cid, headers) {
  const response = await fetch(`https://api.bilibili.com/x/player/playurl?bvid=${encodeURIComponent(bvid)}&cid=${encodeURIComponent(cid)}&qn=32&fnval=16&fourk=0`, {
    headers,
  });
  const payload = await response.json().catch(() => ({}));
  const audio = payload?.data?.dash?.audio?.[0];
  const audioUrl = String(audio?.baseUrl || audio?.base_url || "").trim();
  if (!audioUrl) {
    throw new HttpError("B站音频流获取失败", 502);
  }
  const mediaResponse = await fetch(audioUrl, { headers });
  if (!mediaResponse.ok) {
    throw new HttpError("B站音频下载失败", 502);
  }
  const buffer = await mediaResponse.arrayBuffer();
  const file = new File([buffer], `${bvid}.m4a`, { type: "audio/mp4" });
  return await transcribeUploadedFileInWorker(env, file);
}

async function extractArticleViaTavily(sourceUrl, env) {
  const apiKey = String(env?.TAVILY_API_KEY || "").trim();
  if (!apiKey) {
    throw new Error("missing-tavily-key");
  }
  const response = await fetch("https://api.tavily.com/extract", {
    method: "POST",
    headers: {
      "content-type": "application/json",
    },
    body: JSON.stringify({
      api_key: apiKey,
      urls: [sourceUrl],
      extract_depth: "advanced",
      include_images: false,
    }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(`tavily:${response.status}`);
  }
  const result = Array.isArray(data?.results) ? data.results[0] : null;
  const rawContent = String(result?.raw_content || "").trim();
  if (!rawContent) {
    throw new Error("tavily-empty");
  }
  const derivedTitle = deriveTitleFromMarkdown(rawContent);
  const derivedSourceName = deriveSourceNameFromMarkdown(rawContent);
  return {
    ok: true,
    title: sanitizeCloudExtractTitle(result?.title, derivedTitle, sourceUrl),
    content: normalizeExtractedText(rawContent, 120),
    sourceName: derivedSourceName || safeHostname(sourceUrl),
    sourceUrl,
    publishedAt: "",
    tool: "worker-tavily-extract",
    mediaType: /mp\.weixin\.qq\.com/i.test(sourceUrl) ? "wechat-article" : "web-article",
  };
}

function sanitizeCloudExtractTitle(rawTitle, fallbackTitle, sourceUrl) {
  const title = String(rawTitle || "").trim();
  const host = safeHostname(sourceUrl);
  if (title && title.toLowerCase() !== host.toLowerCase() && !/^(mp\.weixin\.qq\.com|网页文章)$/i.test(title)) {
    return title;
  }
  return String(fallbackTitle || host || "网页文章").trim();
}

function deriveTitleFromMarkdown(value) {
  const lines = String(value || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const heading = lines.find((line) => /^#\s+/.test(line));
  return heading ? heading.replace(/^#\s+/u, "").trim() : "";
}

function deriveSourceNameFromMarkdown(value) {
  const match = String(value || "").match(/^Original\s+(.+?)\s+\[/m);
  return match?.[1] ? String(match[1]).trim() : "";
}

function resolveDouyinExtractMode(env) {
  if (String(env.SILICONFLOW_API_KEY || "").trim()) {
    return "cloud-http";
  }
  if (String(env.VIDEO_FETCH_SERVICE_URL || "").trim() && String(env.VIDEO_FETCH_SERVICE_SECRET || "").trim()) {
    return "cloud-container";
  }
  if (String(env.MAIL_RELAY_URL || "").trim() && String(env.MAIL_RELAY_SECRET || "").trim()) {
    return "local-relay";
  }
  return "unavailable";
}

async function extractDouyinInWorker(rawInput, env) {
  if (!String(env.SILICONFLOW_API_KEY || "").trim()) {
    throw new HttpError("抖音视频转字幕暂不可用，请先配置硅基流动 API", 503);
  }

  const sourceUrl = extractFirstHttpUrl(rawInput);
  if (!sourceUrl) {
    throw new HttpError("没有在分享文案里识别到抖音链接", 400);
  }

  const resolvedUrl = await resolveFinalUrlInWorker(sourceUrl).catch(() => sourceUrl);
  const videoId = extractDouyinVideoId(rawInput) || extractDouyinVideoId(resolvedUrl) || extractDouyinVideoId(sourceUrl);
  const normalizedVideoUrl = videoId ? `https://www.douyin.com/video/${videoId}` : normalizeExtractionUrl(resolvedUrl || sourceUrl);
  const shareText = deriveDouyinShareText(rawInput, normalizedVideoUrl);
  console.log(JSON.stringify({ scope: "douyin-cloud", stage: "start", sourceUrl: normalizedVideoUrl, videoId: videoId || "" }));
  const media = await fetchDouyinMediaInBrowser(normalizedVideoUrl, env, videoId);
  console.log(
    JSON.stringify({
      scope: "douyin-cloud",
      stage: "media-ready",
      videoId: media.videoId || videoId || "",
      bytes: media.buffer?.byteLength || 0,
      title: media.title || "",
    }),
  );
  const file = new File([media.buffer], `${media.videoId || videoId || "douyin"}.mp4`, {
    type: media.contentType || "video/mp4",
  });
  console.log(JSON.stringify({ scope: "douyin-cloud", stage: "transcribe-start", videoId: media.videoId || videoId || "" }));
  const transcript = await transcribeUploadedFileInWorker(env, file);
  console.log(
    JSON.stringify({
      scope: "douyin-cloud",
      stage: "transcribe-done",
      videoId: media.videoId || videoId || "",
      transcriptLength: String(transcript || "").length,
    }),
  );
  const title = buildDouyinClipTitle({
    title: media.title,
    shareText,
    description: media.description,
    transcript,
    videoId: media.videoId || videoId || "",
  });
  const sourceName = String(media.uploader || "").trim() ? `抖音 · ${String(media.uploader).trim()}` : "抖音视频";
  const content = [
    shareText ? `分享文案：${shareText}` : "",
    media.description ? `原视频文案：${String(media.description).trim()}` : "",
    "视频字幕转写：",
    transcript,
  ]
    .filter(Boolean)
    .join("\n\n")
    .slice(0, 20000);

  return {
    ok: true,
    title,
    content,
    sourceName,
    sourceUrl: normalizedVideoUrl,
    publishedAt: normalizeVideoDate(media.uploadDate || ""),
    tool: "worker-douyin-http-asr",
    mediaType: "douyin-video",
  };
}

async function fetchDouyinMediaInBrowser(sourceUrl, env, fallbackVideoId = "") {
  try {
    const mobileHeaders = douyinMobileHeaders();
    const initialResponse = await fetch(sourceUrl, {
      headers: mobileHeaders,
      redirect: "follow",
    });
    const finalUrl = normalizeExtractionUrl(initialResponse.url || sourceUrl);
    const videoId = extractDouyinVideoId(finalUrl) || extractDouyinVideoId(sourceUrl) || fallbackVideoId;
    if (!videoId) {
      throw new HttpError("没有识别到抖音视频 ID", 400);
    }

    console.log(JSON.stringify({ scope: "douyin-cloud", stage: "share-page", videoId }));
    const shareResponse = await fetch(`https://www.iesdouyin.com/share/video/${videoId}`, {
      headers: mobileHeaders,
    });
    if (!shareResponse.ok) {
      throw new HttpError("抖音分享页读取失败", 502);
    }
    const html = await shareResponse.text();
    const routerDataRaw = firstMatch(html, /window\._ROUTER_DATA\s*=\s*([\s\S]*?)<\/script>/i);
    if (!routerDataRaw) {
      throw new HttpError("从抖音分享页解析视频信息失败", 502);
    }

    let routerData = null;
    try {
      routerData = JSON.parse(routerDataRaw);
    } catch {
      throw new HttpError("抖音分享页数据解码失败", 502);
    }

    const loaderData = routerData?.loaderData || {};
    const videoInfo =
      loaderData["video_(id)/page"]?.videoInfoRes
      || loaderData["note_(id)/page"]?.videoInfoRes;
    const item = videoInfo?.item_list?.[0];
    if (!item || typeof item !== "object") {
      throw new HttpError("抖音视频信息缺失", 502);
    }
    if (Array.isArray(item.images) && item.images.length) {
      throw new HttpError("当前是抖音图文笔记，暂不支持云端转写", 422);
    }

    let mediaUrl = String(item?.video?.play_addr?.url_list?.[0] || "").trim();
    if (!mediaUrl) {
      mediaUrl = extractDouyinSrcFromAwemeDetail({ aweme_detail: item });
    }
    mediaUrl = mediaUrl.replace(/playwm/gi, "play");
    if (!mediaUrl || !/^https?:\/\//i.test(mediaUrl)) {
      throw new HttpError("抖音视频流抓取失败", 502);
    }
    const mediaResponse = await fetchPreferredDouyinMedia(mediaUrl, mobileHeaders);
    console.log(
      JSON.stringify({
        scope: "douyin-cloud",
        stage: "media-url",
        mediaUrl: String(mediaResponse.url || mediaUrl).slice(0, 200),
        contentLength: Number(mediaResponse.headers.get("content-length") || 0),
      }),
    );
    const buffer = await mediaResponse.arrayBuffer();
    console.log(JSON.stringify({ scope: "douyin-cloud", stage: "media-fetched", bytes: buffer.byteLength || 0 }));

    return {
      buffer,
      contentType: String(mediaResponse.headers.get("content-type") || "video/mp4"),
      videoId: String(item.aweme_id || item.awemeId || videoId || "").trim(),
      title: String(item.preview_title || item.desc || "").trim(),
      uploader: String(item.author?.nickname || "").trim(),
      description: String(item.desc || "").trim(),
      uploadDate: String(item.create_time || item.createTime || "").trim(),
    };
  } catch (error) {
    console.error(
      JSON.stringify({
        scope: "douyin-cloud",
        stage: "error",
        message: String(error?.message || error || "unknown-error"),
        status: Number(error?.status || 0),
      }),
    );
    if (error instanceof HttpError) {
      throw error;
    }
    throw new HttpError(error?.message || "抖音云端抓取失败", 503);
  }
}

function extractDouyinMetaFromAwemeDetail(detailPayload) {
  const aweme = detailPayload?.aweme_detail;
  if (!aweme || typeof aweme !== "object") {
    return {
      videoId: "",
      title: "",
      uploader: "",
      description: "",
      uploadDate: "",
    };
  }
  return {
    videoId: String(aweme.aweme_id || aweme.awemeId || "").trim(),
    title: String(aweme.preview_title || aweme.desc || "").trim(),
    uploader: String(aweme.author?.nickname || "").trim(),
    description: String(aweme.desc || "").trim(),
    uploadDate: String(aweme.create_time || aweme.createTime || "").trim(),
  };
}

function firstHttpUrlFromList(urls) {
  if (!Array.isArray(urls)) return "";
  const picked = urls.find((entry) => typeof entry === "string" && /^https?:\/\//i.test(entry));
  return String(picked || "").trim();
}

function extractDouyinSrcFromAwemeDetail(detailPayload) {
  const aweme = detailPayload?.aweme_detail;
  const video = aweme?.video;
  if (!video || typeof video !== "object") {
    return "";
  }

  if (Array.isArray(video.bit_rate)) {
    const candidates = video.bit_rate
      .map((entry) => ({
        score: Number(entry?.bit_rate || 0),
        src: firstHttpUrlFromList(entry?.play_addr?.url_list),
      }))
      .filter((entry) => entry.src);
    if (candidates.length) {
      candidates.sort((left, right) => right.score - left.score);
      return candidates[0].src;
    }
  }

  for (const key of ["play_addr_h264", "play_addr", "download_addr", "play_addr_265"]) {
    const src = firstHttpUrlFromList(video?.[key]?.url_list);
    if (src) return src;
  }
  return "";
}

function deepFindDouyinAwemeDetail(value) {
  if (!value) return null;
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = deepFindDouyinAwemeDetail(item);
      if (found) return found;
    }
    return null;
  }
  if (typeof value === "object") {
    if (value.aweme_detail && typeof value.aweme_detail === "object") {
      return value;
    }
    for (const entry of Object.values(value)) {
      const found = deepFindDouyinAwemeDetail(entry);
      if (found) return found;
    }
  }
  return null;
}

function extractDouyinSrcFromSigiState(state) {
  const itemModule = state?.ItemModule || state?.itemModule;
  if (!itemModule || typeof itemModule !== "object") {
    return "";
  }
  for (const value of Object.values(itemModule)) {
    const video = value?.video;
    if (!video || typeof video !== "object") continue;
    for (const key of ["playAddr", "play_addr", "downloadAddr", "download_addr"]) {
      const src = firstHttpUrlFromList(video?.[key]?.urlList || video?.[key]?.url_list);
      if (src) return src;
    }
  }
  return "";
}

function extractDouyinSrcFromHtmlFallback(html) {
  const sigiRaw = firstMatch(html, /<script[^>]+id="SIGI_STATE"[^>]*>([\s\S]*?)<\/script>/i);
  if (sigiRaw) {
    try {
      const src = extractDouyinSrcFromSigiState(JSON.parse(sigiRaw));
      if (src) return src;
    } catch {}
  }

  const renderEncoded = firstMatch(html, /RENDER_DATA=([^&]+)&/i);
  if (renderEncoded) {
    try {
      const decoded = JSON.parse(decodeURIComponent(renderEncoded));
      const found = deepFindDouyinAwemeDetail(decoded);
      const src = extractDouyinSrcFromAwemeDetail(found);
      if (src) return src;
    } catch {}
  }
  return "";
}

function extractDouyinVideoId(value) {
  const text = String(value || "");
  const match =
    text.match(/[?&](?:modal_id|aweme_id)=([0-9]{12,})/i)
    || text.match(/\/(?:video|note)\/([0-9]{12,})/i)
    || text.match(/\b([0-9]{16,})\b/);
  return match?.[1] ? String(match[1]).trim() : "";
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
    .slice(0, 120);
  return headline || cleaned;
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
  return cleaned ? cleaned.slice(0, 80) : "";
}

function buildDouyinClipTitle({ title = "", shareText = "", description = "", transcript = "", videoId = "" }) {
  const candidates = [
    extractDouyinShareHeadline(shareText),
    title,
    shareText,
    description,
    firstSentence(transcript),
    videoId ? `抖音视频 ${videoId}` : "",
  ]
    .map((value) => String(value || "").trim())
    .map((value) => value.replace(/^["“”'‘’]+|["“”'‘’]+$/g, ""))
    .map((value) => value.replace(/^[^\p{L}\p{N}\u4e00-\u9fff]+|[^\p{L}\p{N}\u4e00-\u9fff]+$/gu, ""))
    .filter((value) => isUsefulDouyinTitle(value));
  return String(candidates[0] || "抖音视频转写").slice(0, 80);
}

function isUsefulDouyinTitle(value) {
  const title = String(value || "").trim();
  if (!title || title === "/") return false;
  if (title.length < 4) return false;
  return !/^(ai|视频|抖音视频|douyin)$/i.test(title);
}

function normalizeVideoDate(value) {
  const text = String(value || "").trim();
  if (/^\d{8}$/.test(text)) {
    return `${text.slice(0, 4)}-${text.slice(4, 6)}-${text.slice(6, 8)}`;
  }
  if (/^\d{10}$/.test(text)) {
    return new Date(Number(text) * 1000).toISOString();
  }
  return text;
}

function douyinMobileHeaders() {
  return {
    "user-agent": DOUYIN_MOBILE_USER_AGENT,
    "accept-language": "zh-CN,zh;q=0.9,en;q=0.7",
  };
}

async function fetchPreferredDouyinMedia(sourceUrl, headers) {
  const candidates = [
    String(sourceUrl || "").replace(/ratio=\d+p/gi, "ratio=540p"),
    String(sourceUrl || "").trim(),
  ].filter(Boolean);

  const seen = new Set();
  let lastResponse = null;
  for (const candidate of candidates) {
    if (seen.has(candidate)) continue;
    seen.add(candidate);
    try {
      const response = await fetch(candidate, {
        headers: {
          ...headers,
          referer: "https://www.iesdouyin.com/",
        },
        redirect: "follow",
      });
      if (response.ok) {
        return response;
      }
      lastResponse = response;
    } catch {}
  }

  throw new HttpError("抖音视频下载失败", Number(lastResponse?.status || 502));
}

async function extractDouyinViaVideoService(rawInput, env) {
  const baseUrl = String(env.VIDEO_FETCH_SERVICE_URL || "").trim();
  if (!baseUrl) {
    throw new HttpError("抖音云端抓取服务尚未配置", 503);
  }

  const response = await fetch(`${baseUrl.replace(/\/$/, "")}/api/extract/douyin`, {
    method: "POST",
    headers: {
      ...JSON_CONTENT_TYPE,
      "x-neural-video-secret": String(env.VIDEO_FETCH_SERVICE_SECRET || "").trim(),
    },
    body: JSON.stringify({
      input: String(rawInput || "").trim(),
    }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new HttpError(data.error || data.message || "抖音云端抓取失败", response.status || 503);
  }
  return data;
}

async function forwardExtractArticleToRelay(sourceInput, sourceUrl, env) {
  const relayUrl = String(env.MAIL_RELAY_URL || "").trim();
  if (!relayUrl) {
    throw new HttpError("正文提取暂不可用，请稍后再试", 503);
  }

  const endpoint = `${relayUrl.replace(/\/$/, "")}/api/extract-article`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: JSON_CONTENT_TYPE,
    body: JSON.stringify({ url: sourceInput || sourceUrl }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new HttpError(data.error || "正文提取暂不可用，请稍后再试", response.status || 503);
  }
  return data;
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

function escapeRegExp(value) {
  return String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function extractArticleViaReader(sourceUrl) {
  const readerUrl = `https://r.jina.ai/http://${String(sourceUrl).replace(/^https?:\/\//i, "")}`;
  const response = await fetch(readerUrl, {
    headers: {
      "user-agent": "Mozilla/5.0",
      "accept-language": "zh-CN,zh;q=0.9,en;q=0.7",
    },
  });
  if (!response.ok) {
    throw new HttpError("链接正文抓取失败，请稍后再试", 502);
  }
  const raw = await response.text();
  const lines = String(raw || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const titleLine = lines.find((line) => !/^url source:/i.test(line) && !/^warning:/i.test(line) && !/^published time:/i.test(line))
    || safeHostname(sourceUrl)
    || "网页文章";
  const title = String(titleLine || "").replace(/^title:\s*/i, "").trim() || safeHostname(sourceUrl) || "网页文章";
  const readerBody = lines
    .filter(
      (line) =>
        !/^title:\s*/i.test(line)
        && !/^url source:/i.test(line)
        && !/^warning:/i.test(line)
        && !/^published time:/i.test(line)
        && !/^markdown content:\s*/i.test(line),
    )
    .join("\n\n");
  const content = normalizeExtractedText(readerBody, 120);
  return {
    ok: true,
    title,
    content,
    sourceName: safeHostname(sourceUrl),
    sourceUrl,
    publishedAt: "",
    tool: "worker-reader-fallback",
    mediaType: /mp\.weixin\.qq\.com/i.test(sourceUrl) ? "wechat-article" : "web-article",
  };
}

function normalizeExtractionUrl(value) {
  return String(value || "")
    .trim()
    .replace(/[)\]}>》】），。,!！?？;；:'"“”‘’]+$/u, "");
}

function extractWechatHtml(sourceUrl, html) {
  const title =
    firstMatch(html, /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"]+)["']/i) ||
    firstMatch(html, /id=["']activity-name["'][^>]*>\s*([\s\S]*?)\s*<\/[^>]+>/i) ||
    extractTitleFromHtml(html) ||
    "公众号文章";
  const sourceName =
    firstMatch(html, /<meta[^>]+name=["']author["'][^>]+content=["']([^"]+)["']/i) ||
    firstMatch(html, /var\s+nickname\s*=\s*htmlDecode\("([^"]+)"\)/i) ||
    firstMatch(html, /<strong[^>]*class=["'][^"']*profile_nickname[^"']*["'][^>]*>\s*([\s\S]*?)<\/strong>/i) ||
    "微信公众号";
  const publishedAt =
    firstMatch(html, /var\s+createTime\s*=\s*['"]?(\d{10})['"]?/i) ||
    firstMatch(html, /data-publish-time=["']([^"']+)["']/i) ||
    "";
  const contentHtml =
    firstMatch(html, /id=["']js_content["'][^>]*>([\s\S]*?)<\/section>\s*<\/div>/i) ||
    firstMatch(html, /id=["']js_content["'][^>]*>([\s\S]*?)<\/div>\s*<script/i) ||
    html;
  return {
    ok: true,
    title: decodeHtml(title).trim(),
    content: normalizeExtractedText(htmlToText(contentHtml), 220),
    sourceName: decodeHtml(sourceName).trim(),
    sourceUrl,
    publishedAt: normalizePublishedAt(publishedAt),
    tool: "worker-wechat-html",
    mediaType: "wechat-article",
  };
}

function extractGenericHtml(sourceUrl, html) {
  const title =
    firstMatch(html, /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"]+)["']/i) ||
    firstMatch(html, /<meta[^>]+name=["']twitter:title["'][^>]+content=["']([^"]+)["']/i) ||
    extractTitleFromHtml(html) ||
    "网页文章";
  const sourceName =
    firstMatch(html, /<meta[^>]+property=["']og:site_name["'][^>]+content=["']([^"]+)["']/i) ||
    safeHostname(sourceUrl);
  const publishedAt =
    firstMatch(html, /<meta[^>]+property=["']article:published_time["'][^>]+content=["']([^"]+)["']/i) ||
    firstMatch(html, /<time[^>]+datetime=["']([^"]+)["']/i) ||
    "";
  const description =
    firstMatch(html, /<meta[^>]+name=["']description["'][^>]+content=["']([^"]+)["']/i) ||
    firstMatch(html, /<meta[^>]+property=["']og:description["'][^>]+content=["']([^"]+)["']/i) ||
    "";
  const contentHtml =
    firstMatch(html, /<article[^>]*>([\s\S]*?)<\/article>/i) ||
    firstMatch(html, /<main[^>]*>([\s\S]*?)<\/main>/i) ||
    html;
  return {
    ok: true,
    title: decodeHtml(title).trim(),
    content: normalizeExtractedText(`${decodeHtml(description)}\n\n${htmlToText(contentHtml)}`, 220),
    sourceName: decodeHtml(sourceName).trim(),
    sourceUrl,
    publishedAt: normalizePublishedAt(publishedAt),
    tool: "worker-web-html",
    mediaType: "web-article",
  };
}

function firstMatch(text, pattern) {
  const match = String(text || "").match(pattern);
  return match?.[1] ? String(match[1]).trim() : "";
}

function extractTitleFromHtml(html) {
  return firstMatch(html, /<title[^>]*>([\s\S]*?)<\/title>/i);
}

function safeHostname(value) {
  try {
    return new URL(value).hostname.replace(/^www\./i, "");
  } catch {
    return "网页来源";
  }
}

function htmlToText(html) {
  return decodeHtml(
    String(html || "")
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/p>/gi, "\n\n")
      .replace(/<\/div>/gi, "\n")
      .replace(/<[^>]+>/g, " ")
      .replace(/\u00a0/g, " "),
  );
}

function decodeHtml(value) {
  return String(value || "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/&#(\d+);/g, (_, code) => {
      try {
        return String.fromCodePoint(Number(code));
      } catch {
        return "";
      }
    });
}

function normalizeExtractedText(value, minCjk = 180) {
  const text = String(value || "")
    .replace(/\r/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
  const segments = text
    .split(/\n+/)
    .map((segment) => segment.trim())
    .filter(
      (segment) =>
        segment
        && !/^(赞赏|阅读原文|微信扫一扫|继续滑动看下一个|喜欢此内容的人还喜欢)$/u.test(segment)
        && !/^skip to main content$/i.test(segment)
        && !/^openai$/i.test(segment),
    );
  const joined = segments.join("\n\n").trim();
  if (!isSufficientArticleText(joined, minCjk)) {
    throw new HttpError("提取到的正文过短，暂时不作为正式剪藏内容", 422);
  }
  return joined;
}

function normalizePublishedAt(value) {
  const text = String(value || "").trim();
  if (!text) return "";
  if (/^\d{10}$/.test(text)) {
    return new Date(Number(text) * 1000).toISOString();
  }
  const parsed = Date.parse(text);
  return Number.isNaN(parsed) ? text : new Date(parsed).toISOString();
}

function countCjk(value) {
  return (String(value || "").match(/[\u3400-\u9fff]/g) || []).length;
}

function countLatinWords(value) {
  return (String(value || "").match(/[A-Za-z][A-Za-z'-]*/g) || []).length;
}

function isSufficientArticleText(value, minCjk) {
  const cjkCount = countCjk(value);
  if (cjkCount >= minCjk) return true;
  const latinWords = countLatinWords(value);
  return latinWords >= Math.max(90, Math.floor(minCjk * 0.75));
}

function inferUploadedMediaKind(file) {
  const mime = String(file?.type || "").toLowerCase();
  const name = String(file?.name || "").toLowerCase();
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

function buildMediaObjectKey(filename, mediaKind, uploadedAt) {
  const ext = String(filename || "").match(/\.[^.]+$/u)?.[0] || (mediaKind === "video" ? ".mp4" : ".wav");
  const safeBase = String(filename || "upload")
    .replace(/\.[^.]+$/u, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48) || "upload";
  return `uploads/${uploadedAt.slice(0, 10)}/${Date.now()}-${safeBase}${ext}`;
}

async function transcribeUploadedFileInWorker(env, file) {
  const form = new FormData();
  form.set("model", String(env.SILICONFLOW_ASR_MODEL || "FunAudioLLM/SenseVoiceSmall"));
  form.set("file", file, file.name || "upload.bin");
  const response = await fetch(`${String(env.SILICONFLOW_API_BASE || "https://api.siliconflow.cn/v1").replace(/\/$/, "")}/audio/transcriptions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${String(env.SILICONFLOW_API_KEY || "").trim()}`,
    },
    body: form,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new HttpError(data?.error?.message || data?.message || "音频/视频转写失败", response.status || 500);
  }
  const text = String(data?.text || data?.result || "").trim();
  if (!text) {
    throw new HttpError("转写结果为空", 502);
  }
  return text;
}

function buildCloudTranscriptionContent(transcript, originalName, mediaKind) {
  const label = mediaKind === "video" ? "视频转写" : "录音转写";
  return [`原始文件：${originalName}`, "", `${label}：`, String(transcript || "").trim()].join("\n");
}

async function handleArticleAI(body, request, env) {
  const prompt = String(body?.prompt || "").trim();
  const mode = String(body?.mode || "full").trim().toLowerCase();
  const selection = String(body?.selection || "").trim();
  const article = body?.article && typeof body.article === "object" ? body.article : {};
  const title = String(article.title || "").trim();
  const summary = String(article.summary || "").trim();
  const fullArticle = String(article.article || "").trim();
  const sourceName = String(article.sourceName || "").trim();
  const sourceUrl = String(article.sourceUrl || "").trim();

  if (!prompt) throw new HttpError("请输入问题", 400);
  if (!title || !fullArticle) throw new HttpError("缺少文章正文，暂时无法问 AI", 400);

  const reply = await requestMiniMaxAnswer(env, {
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

  return json({ ok: true, reply }, 200, request, env);
}

async function handleClipAIDraft(body, request, env) {
  const title = String(body?.title || "").trim();
  const sourceUrl = String(body?.sourceUrl || "").trim();
  const sourceName = String(body?.sourceName || "").trim();
  const content = String(body?.content || "").trim();
  if (!content) {
    throw new HttpError("缺少可供整理的正文", 400);
  }

  let draft;
  const minimaxApiKey = String(env.MINIMAX_API_KEY || "").trim();
  const relayUrl = String(env.MAIL_RELAY_URL || "").trim();
  if (minimaxApiKey) {
    draft = await requestMiniMaxClipDraft(env, {
      title,
      sourceUrl,
      sourceName,
      content,
    });
  } else if (relayUrl) {
    const endpoint = `${relayUrl.replace(/\/$/, "")}/api/clip-ai-draft`;
    const response = await fetch(endpoint, {
      method: "POST",
      headers: JSON_CONTENT_TYPE,
      body: JSON.stringify({
        title,
        sourceUrl,
        sourceName,
        content,
      }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new HttpError(data.error || "AI 整理暂不可用，请稍后再试", response.status || 503);
    }
    draft = data;
  } else {
    throw new HttpError("AI 整理暂不可用，请稍后再试", 503);
  }
  return json({ ok: true, ...draft }, 200, request, env);
}

async function requestMiniMaxAnswer(env, payload) {
  const apiKey = String(env.MINIMAX_API_KEY || "").trim();
  if (!apiKey) {
    throw new HttpError("AI 问答暂不可用，请稍后再试", 503);
  }

  const endpoint = `${String(env.MINIMAX_API_BASE || "https://api.minimaxi.com/anthropic/v1").replace(/\/$/, "")}/messages`;
  const model = String(env.MINIMAX_MODEL || "MiniMax-M2.7").trim();
  const mode = String(payload?.mode || "full").trim().toLowerCase();
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model,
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
    throw new HttpError(data?.error?.message || data?.message || "AI 问答暂不可用，请稍后再试", response.status || 503);
  }

  const reply = Array.isArray(data?.content)
    ? data.content
        .map((entry) => String(entry?.text || "").trim())
        .filter(Boolean)
        .join("\n\n")
    : String(data?.reply || data?.message || "").trim();

  if (!reply) {
    throw new HttpError("AI 没有返回有效内容，请稍后再试", 502);
  }
  return reply;
}

async function requestMiniMaxClipDraft(env, payload) {
  const apiKey = String(env.MINIMAX_API_KEY || "").trim();
  if (!apiKey) {
    throw new HttpError("AI 整理暂不可用，请稍后再试", 503);
  }

  const endpoint = `${String(env.MINIMAX_API_BASE || "https://api.minimaxi.com/anthropic/v1").replace(/\/$/, "")}/messages`;
  const model = String(env.MINIMAX_MODEL || "MiniMax-M2.7").trim();
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model,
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
    throw new HttpError(data?.error?.message || data?.message || "AI 整理暂不可用，请稍后再试", response.status || 503);
  }
  if (!data || Object.keys(data).length === 0) {
    throw new HttpError("AI 服务响应异常，请稍后重试", 502);
  }
  const rawReply = Array.isArray(data?.content)
    ? data.content.map((entry) => String(entry?.text || "").trim()).filter(Boolean).join("\n\n")
    : String(data?.reply || data?.message || "").trim();
  if (!rawReply) {
    throw new HttpError("AI 返回内容为空，请稍后重试", 502);
  }
  const parsed = extractJsonObject(rawReply);
  if (!parsed) {
    throw new HttpError("AI 返回格式不正确，请稍后重试", 502);
  }
  return {
    title: String(parsed.title || payload?.title || "").trim(),
    tags: normalizeTagsOutput(parsed.tags),
    summary: String(parsed.summary || "").trim(),
    processedContent: String(parsed.processedContent || payload?.content || "").trim(),
  };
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
function isValidHttpUrl(value) {
  try {
    const parsed = new URL(String(value || "").trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

async function handleRegister(body, request, env) {
  const email = normalizeEmail(body?.email);
  const code = String(body?.code || "").trim();
  const name = String(body?.name || "").trim();
  const password = String(body?.password || "");

  if (!isValidEmail(email)) throw new HttpError("请输入有效邮箱", 400);
  if (!name) throw new HttpError("请填写名字", 400);
  if (password.length < 6) throw new HttpError("密码至少 6 位", 400);

  const existingUser = await getUserByEmail(env, email);
  if (existingUser?.password_hash) throw new HttpError("这个邮箱已经注册过了", 400);

  const nameKey = normalizeNameKey(name);
  const nameOwner = await getUserByNameKey(env, nameKey);
  if (nameOwner && nameOwner.email !== email) {
    throw new HttpError("这个名字已经被占用了", 400);
  }

  await consumeCode(env, email, code);

  const baseUser = buildDefaultUser(email);
  const now = new Date().toISOString();
  const user = {
    ...baseUser,
    name,
    name_key: nameKey,
    password_hash: hashPassword(password),
    updated_at: now,
    verified_at: now,
  };

  await upsertUser(env, user);
  const profile = await saveUserProfile(env, email, user, {
    email,
    name,
    avatarSeed: email,
  });
  const token = await issueSession(env, email);

  return json(
    {
      ok: true,
      token,
      email,
      name,
      profile,
    },
    200,
    request,
    env,
  );
}

async function handleLogin(body, request, env) {
  const account = String(body?.account || "").trim();
  const password = String(body?.password || "");
  if (!account) throw new HttpError("请输入邮箱或名字", 400);
  if (!password) throw new HttpError("请输入密码", 400);

  const matched = await findUserByAccount(env, account);
  if (!matched?.user) throw new HttpError("账号或密码错误", 401);
  if (!matched.user.password_hash) throw new HttpError("这个账号还没完成注册", 400);
  if (!verifyPassword(password, matched.user.password_hash)) throw new HttpError("账号或密码错误", 401);

  const token = await issueSession(env, matched.email);
  const profile = await readUserProfile(env, matched.email, matched.user);
  const now = new Date().toISOString();
  await env.DB.prepare("UPDATE users SET updated_at = ? WHERE email = ?").bind(now, matched.email).run();

  return json(
    {
      ok: true,
      token,
      email: matched.email,
      name: matched.user.name,
      profile,
    },
    200,
    request,
    env,
  );
}

async function handleVerifyCode(body, request, env) {
  const email = normalizeEmail(body?.email);
  const code = String(body?.code || "").trim();
  const name = String(body?.name || "").trim();
  if (!isValidEmail(email)) throw new HttpError("请输入有效邮箱", 400);
  await consumeCode(env, email, code);

  const existingUser = (await getUserByEmail(env, email)) || buildDefaultUser(email);
  const resolvedName = name || existingUser.name || email.split("@")[0];
  const nameKey = normalizeNameKey(resolvedName);
  const collision = await getUserByNameKey(env, nameKey);
  if (collision && collision.email !== email) {
    throw new HttpError("这个名字已经被占用了", 400);
  }

  const user = {
    ...existingUser,
    email,
    name: resolvedName,
    name_key: nameKey,
    updated_at: new Date().toISOString(),
    verified_at: existingUser.verified_at || new Date().toISOString(),
  };

  await upsertUser(env, user);
  const profile = await saveUserProfile(env, email, user, {
    email,
    name: resolvedName,
    avatarSeed: email,
  });
  const token = await issueSession(env, email);

  return json(
    {
      ok: true,
      token,
      email,
      name: resolvedName,
      profile,
    },
    200,
    request,
    env,
  );
}

async function sendVerificationMail(env, payload) {
  const mailMode = resolveMailMode(env);
  if (mailMode === "resend") {
    await sendVerificationMailWithResend(env, payload);
    return;
  }
  const relayUrl = String(env.MAIL_RELAY_URL || "").trim();
  const relaySecret = String(env.MAIL_RELAY_SECRET || "").trim();
  if (!relayUrl || !relaySecret) {
    throw new HttpError("验证码暂不可用，请稍后再试", 503);
  }

  const endpoint = `${relayUrl.replace(/\/$/, "")}/internal/mail/send-code`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      ...JSON_CONTENT_TYPE,
      "x-neural-relay-secret": relaySecret,
    },
    body: JSON.stringify(payload),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new HttpError(data.error || "验证码暂不可用，请稍后再试", 503);
  }
}

function resolveMailMode(env) {
  if (String(env.RESEND_API_KEY || "").trim() && String(env.RESEND_FROM || "").trim()) {
    return "resend";
  }
  if (String(env.MAIL_RELAY_URL || "").trim() && String(env.MAIL_RELAY_SECRET || "").trim()) {
    return "relay";
  }
  return "disabled";
}

async function sendVerificationMailWithResend(env, payload) {
  const apiKey = String(env.RESEND_API_KEY || "").trim();
  const from = String(env.RESEND_FROM || "").trim();
  if (!apiKey || !from) {
    throw new HttpError("验证码暂不可用，请稍后再试", 503);
  }
  const { email, name = "", scene = "register", code } = payload || {};
  const sceneLabel = scene === "login" ? "登录验证" : "注册验证";
  const targetName = String(name || "").trim() || "朋友";
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [email],
      subject: `Neural Junction ${sceneLabel}验证码`,
      html: `
        <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;line-height:1.7;color:#1f1a17">
          <h2 style="margin:0 0 12px;font-size:22px;">Neural Junction</h2>
          <p style="margin:0 0 12px;">${targetName}，你好。</p>
          <p style="margin:0 0 12px;">你正在进行 <strong>${sceneLabel}</strong>，本次验证码为：</p>
          <p style="margin:18px 0;padding:14px 18px;border-radius:12px;background:#f6f0e4;font-size:30px;font-weight:700;letter-spacing:4px;">${String(code || "").trim()}</p>
          <p style="margin:0 0 8px;">验证码 10 分钟内有效，请勿转发给他人。</p>
          <p style="margin:0;color:#7d7366;font-size:13px;">如果这不是你的操作，可以直接忽略此邮件。</p>
        </div>
      `,
    }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new HttpError(data?.message || data?.error || "验证码暂不可用，请稍后再试", 503);
  }
}

async function requireSession(request, env) {
  const authorization = String(request.headers.get("authorization") || "");
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : "";
  if (!token) throw new HttpError("登录状态无效，请重新登录", 401);
  const session = await env.DB
    .prepare("SELECT token, email, created_at, expires_at FROM sessions WHERE token = ?")
    .bind(token)
    .first();
  if (!session || Date.now() > Number(session.expires_at || 0)) {
    if (session?.token) {
      await env.DB.prepare("DELETE FROM sessions WHERE token = ?").bind(token).run().catch(() => {});
    }
    throw new HttpError("登录状态无效，请重新登录", 401);
  }
  return session;
}

async function requireAdminSession(request, env) {
  const session = await requireSession(request, env);
  if (!adminEmails(env).includes(normalizeEmail(session.email))) {
    throw new HttpError("当前账号没有管理权限", 403);
  }
  return session;
}

async function consumeCode(env, email, code) {
  const record = await env.DB
    .prepare("SELECT email, code_hash, expires_at, tries FROM verification_codes WHERE email = ?")
    .bind(email)
    .first();
  if (!record) throw new HttpError("请先发送验证码", 400);
  if (Date.now() > Number(record.expires_at || 0)) {
    await env.DB.prepare("DELETE FROM verification_codes WHERE email = ?").bind(email).run();
    throw new HttpError("验证码已过期，请重新发送", 400);
  }
  const tries = Number(record.tries || 0) + 1;
  if (tries > MAX_CODE_TRIES) {
    await env.DB.prepare("DELETE FROM verification_codes WHERE email = ?").bind(email).run();
    throw new HttpError("验证码尝试次数过多，请重新发送", 400);
  }
  if (sha256(code) !== String(record.code_hash || "")) {
    await env.DB.prepare("UPDATE verification_codes SET tries = ? WHERE email = ?").bind(tries, email).run();
    throw new HttpError("验证码不正确", 400);
  }
  await env.DB.prepare("DELETE FROM verification_codes WHERE email = ?").bind(email).run();
  return record;
}

async function issueSession(env, email) {
  const token = randomBytes(24).toString("hex");
  const createdAt = Date.now();
  const expiresAt = createdAt + SESSION_TTL_MS;
  await env.DB
    .prepare("INSERT OR REPLACE INTO sessions (token, email, created_at, expires_at) VALUES (?, ?, ?, ?)")
    .bind(token, email, createdAt, expiresAt)
    .run();
  return token;
}

async function getUserByEmail(env, email) {
  if (!email) return null;
  return env.DB
    .prepare(
      "SELECT email, name, name_key, password_hash, profile_prefix, created_at, updated_at, verified_at FROM users WHERE email = ?",
    )
    .bind(email)
    .first();
}

async function getUserByNameKey(env, nameKey) {
  if (!nameKey) return null;
  return env.DB
    .prepare(
      "SELECT email, name, name_key, password_hash, profile_prefix, created_at, updated_at, verified_at FROM users WHERE name_key = ?",
    )
    .bind(nameKey)
    .first();
}

async function findUserByAccount(env, account) {
  const rawAccount = String(account || "").trim();
  if (!rawAccount) return null;
  const email = normalizeEmail(rawAccount);
  if (isValidEmail(email)) {
    const user = await getUserByEmail(env, email);
    if (user) return { email, user };
  }
  const nameKey = normalizeNameKey(rawAccount);
  const user = await getUserByNameKey(env, nameKey);
  if (!user) return null;
  return { email: user.email, user };
}

function buildDefaultUser(email) {
  const now = new Date().toISOString();
  const baseName = email.split("@")[0] || "访客";
  return {
    email,
    name: baseName,
    name_key: normalizeNameKey(baseName),
    password_hash: "",
    profile_prefix: safeUserPrefix(baseName, email),
    created_at: now,
    updated_at: now,
    verified_at: now,
  };
}

async function upsertUser(env, user) {
  const normalized = {
    ...buildDefaultUser(normalizeEmail(user.email)),
    ...user,
    email: normalizeEmail(user.email),
    name: String(user.name || "").trim() || normalizeEmail(user.email).split("@")[0],
    name_key: normalizeNameKey(user.name_key || user.name || normalizeEmail(user.email).split("@")[0]),
    profile_prefix: String(user.profile_prefix || safeUserPrefix(user.name, user.email)),
    password_hash: String(user.password_hash || ""),
    created_at: String(user.created_at || new Date().toISOString()),
    updated_at: String(user.updated_at || new Date().toISOString()),
    verified_at: String(user.verified_at || ""),
  };
  await env.DB
    .prepare(
      "INSERT OR REPLACE INTO users (email, name, name_key, password_hash, profile_prefix, created_at, updated_at, verified_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(
      normalized.email,
      normalized.name,
      normalized.name_key,
      normalized.password_hash,
      normalized.profile_prefix,
      normalized.created_at,
      normalized.updated_at,
      normalized.verified_at,
    )
    .run();
  return normalized;
}

async function readUserProfile(env, email, user) {
  const normalizedEmail = normalizeEmail(email);
  const resolvedUser = user || buildDefaultUser(normalizedEmail);
  const defaults = userDefaultProfile(normalizedEmail, resolvedUser);
  const [profileMeta, favorites, later, read, notes, highlights, threads, clipDraft] = await Promise.all([
    readProfileObject(env, normalizedEmail, resolvedUser, PROFILE_FILES.profile, {}),
    readProfileObject(env, normalizedEmail, resolvedUser, PROFILE_FILES.favorites, []),
    readProfileObject(env, normalizedEmail, resolvedUser, PROFILE_FILES.later, []),
    readProfileObject(env, normalizedEmail, resolvedUser, PROFILE_FILES.read, []),
    readProfileObject(env, normalizedEmail, resolvedUser, PROFILE_FILES.notes, []),
    readProfileObject(env, normalizedEmail, resolvedUser, PROFILE_FILES.highlights, []),
    readProfileObject(env, normalizedEmail, resolvedUser, PROFILE_FILES.threads, {}),
    readProfileObject(env, normalizedEmail, resolvedUser, PROFILE_FILES.clipDraft, {}),
  ]);

  return normalizeProfile({
    ...defaults,
    ...profileMeta,
    email: normalizedEmail,
    name: String(profileMeta.name || resolvedUser.name || defaults.name).trim() || defaults.name,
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

async function saveUserProfile(env, email, user, profile) {
  const normalizedEmail = normalizeEmail(email);
  const resolvedUser = await upsertUser(env, user || buildDefaultUser(normalizedEmail));
  const defaults = userDefaultProfile(normalizedEmail, resolvedUser);
  const normalizedProfile = normalizeProfile({
    ...defaults,
    ...(profile && typeof profile === "object" ? profile : {}),
    email: normalizedEmail,
    name: String(profile?.name || resolvedUser.name || defaults.name).trim() || defaults.name,
    avatarSeed: String(profile?.avatarSeed || defaults.avatarSeed),
  });
  const prefix = String(resolvedUser.profile_prefix || safeUserPrefix(resolvedUser.name, normalizedEmail));
  const updatedAt = new Date().toISOString();
  const objectEntries = [
    [PROFILE_FILES.profile, JSON.stringify({
      email: normalizedProfile.email,
      name: normalizedProfile.name,
      avatarSeed: normalizedProfile.avatarSeed,
      createdAt: normalizedProfile.createdAt,
      preferences: normalizedProfile.preferences,
    })],
    [PROFILE_FILES.favorites, JSON.stringify(normalizedProfile.favorites)],
    [PROFILE_FILES.later, JSON.stringify(normalizedProfile.later)],
    [PROFILE_FILES.read, JSON.stringify(normalizedProfile.read)],
    [PROFILE_FILES.notes, JSON.stringify(normalizedProfile.notes)],
    [PROFILE_FILES.highlights, JSON.stringify(normalizedProfile.highlights)],
    [PROFILE_FILES.threads, JSON.stringify(normalizedProfile.promptThreads)],
    [PROFILE_FILES.clipDraft, JSON.stringify(normalizedProfile.clipDraft)],
  ];

  if (env.PROFILES_BUCKET) {
    await Promise.all(
      objectEntries.map(([key, value]) =>
        env.PROFILES_BUCKET.put(`users/${prefix}/${key}`, value, {
          httpMetadata: { contentType: "application/json; charset=utf-8" },
        }),
      ),
    );
  }

  await env.DB.batch(
    objectEntries.map(([key, value]) =>
      env.DB
        .prepare(
          "INSERT OR REPLACE INTO profile_objects (email, object_key, json_value, updated_at) VALUES (?, ?, ?, ?)",
        )
        .bind(normalizedEmail, key, value, updatedAt),
    ),
  );

  await env.DB.prepare("UPDATE users SET updated_at = ?, profile_prefix = ? WHERE email = ?").bind(updatedAt, prefix, normalizedEmail).run();
  return normalizedProfile;
}

async function listAdminUsers(env) {
  const rows = await env.DB
    .prepare("SELECT email, name, name_key, password_hash, profile_prefix, created_at, updated_at, verified_at FROM users ORDER BY updated_at DESC")
    .all();
  return (rows?.results || []).map((entry) => sanitizeAdminUser(entry));
}

async function createAdminUser(env, body) {
  const email = normalizeEmail(body?.email);
  const name = String(body?.name || "").trim();
  const password = String(body?.password || "");
  if (!isValidEmail(email)) throw new HttpError("请输入有效邮箱", 400);
  if (!name) throw new HttpError("请填写名字", 400);
  if (password.length < 6) throw new HttpError("密码至少 6 位", 400);
  if (await getUserByEmail(env, email)) throw new HttpError("这个邮箱已经存在", 400);
  const nameKey = normalizeNameKey(name);
  const nameOwner = await getUserByNameKey(env, nameKey);
  if (nameOwner && nameOwner.email !== email) throw new HttpError("这个名字已经被使用", 400);

  const now = new Date().toISOString();
  const user = {
    ...buildDefaultUser(email),
    email,
    name,
    name_key: nameKey,
    password_hash: hashPassword(password),
    updated_at: now,
    verified_at: now,
  };
  await upsertUser(env, user);
  await saveUserProfile(env, email, user, {
    ...userDefaultProfile(email, user),
    name,
  });
  return sanitizeAdminUser((await getUserByEmail(env, email)) || user);
}

async function updateAdminUser(env, body) {
  const email = normalizeEmail(body?.email);
  const nextName = String(body?.name || "").trim();
  const nextPassword = String(body?.password || "");
  if (!email) throw new HttpError("缺少用户邮箱", 400);
  const existing = await getUserByEmail(env, email);
  if (!existing) throw new HttpError("没有找到这个用户", 404);
  if (!nextName && !nextPassword) throw new HttpError("至少修改名字或密码其中一项", 400);

  const user = {
    ...existing,
  };
  if (nextName) {
    const nameKey = normalizeNameKey(nextName);
    const collision = await getUserByNameKey(env, nameKey);
    if (collision && collision.email !== email) throw new HttpError("这个名字已经被使用", 400);
    user.name = nextName;
    user.name_key = nameKey;
  }
  if (nextPassword) {
    if (nextPassword.length < 6) throw new HttpError("密码至少 6 位", 400);
    user.password_hash = hashPassword(nextPassword);
  }
  user.updated_at = new Date().toISOString();
  await upsertUser(env, user);
  const currentProfile = await readUserProfile(env, email, user);
  await saveUserProfile(env, email, user, {
    ...currentProfile,
    name: user.name,
  });
  return sanitizeAdminUser((await getUserByEmail(env, email)) || user);
}

async function deleteAdminUser(env, email, actorEmail) {
  const normalizedEmail = normalizeEmail(email);
  if (!normalizedEmail) throw new HttpError("缺少用户邮箱", 400);
  if (normalizedEmail === normalizeEmail(actorEmail)) throw new HttpError("不能删除当前管理员账号", 400);
  const user = await getUserByEmail(env, normalizedEmail);
  if (!user) throw new HttpError("没有找到这个用户", 404);

  await env.DB.batch([
    env.DB.prepare("DELETE FROM users WHERE email = ?").bind(normalizedEmail),
    env.DB.prepare("DELETE FROM verification_codes WHERE email = ?").bind(normalizedEmail),
    env.DB.prepare("DELETE FROM sessions WHERE email = ?").bind(normalizedEmail),
    env.DB.prepare("DELETE FROM profile_objects WHERE email = ?").bind(normalizedEmail),
  ]);

  if (env.PROFILES_BUCKET) {
    const prefix = `users/${String(user.profile_prefix || safeUserPrefix(user.name, normalizedEmail)).replace(/^\/+|\/+$/g, "")}/`;
    let cursor;
    do {
      const listed = await env.PROFILES_BUCKET.list({ prefix, cursor });
      const keys = (listed.objects || []).map((entry) => entry.key).filter(Boolean);
      if (keys.length) {
        await env.PROFILES_BUCKET.delete(keys);
      }
      cursor = listed.truncated ? listed.cursor : undefined;
    } while (cursor);
  }
}

async function ensureExternalTokenTable(env) {
  if (env.__externalTokenTableReady) return;
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS external_api_tokens (
      token_hash TEXT PRIMARY KEY,
      token_prefix TEXT NOT NULL,
      name TEXT NOT NULL,
      scopes TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL,
      last_used_at TEXT
    )`,
  ).run();
  env.__externalTokenTableReady = true;
}

function parseExternalScopes(value) {
  const requested = Array.isArray(value) ? value : String(value || "").split(/[,\s]+/);
  const scopes = [...new Set(requested.map((entry) => String(entry || "").trim().toLowerCase()).filter(Boolean))];
  return scopes.filter((entry) => ["extract", "transcribe"].includes(entry));
}

function buildExternalTokenValue() {
  return `${EXTERNAL_TOKEN_PREFIX}${randomBytes(20).toString("hex")}`;
}

async function listExternalApiTokens(env) {
  await ensureExternalTokenTable(env);
  const rows = await env.DB
    .prepare("SELECT token_hash, token_prefix, name, scopes, status, created_at, last_used_at FROM external_api_tokens ORDER BY created_at DESC")
    .all();
  return (rows?.results || []).map((entry) => ({
    tokenHash: String(entry.token_hash || ""),
    tokenPrefix: String(entry.token_prefix || ""),
    name: String(entry.name || ""),
    scopes: parseExternalScopes(entry.scopes),
    status: String(entry.status || "active"),
    createdAt: String(entry.created_at || ""),
    lastUsedAt: String(entry.last_used_at || ""),
  }));
}

async function createExternalApiToken(env, body) {
  await ensureExternalTokenTable(env);
  const name = String(body?.name || "").trim();
  const scopes = parseExternalScopes(body?.scopes || ["extract", "transcribe"]);
  if (!name) throw new HttpError("请填写 token 名称", 400);
  if (!scopes.length) throw new HttpError("至少选择一个权限", 400);
  const tokenValue = buildExternalTokenValue();
  const tokenHash = sha256(tokenValue);
  const createdAt = new Date().toISOString();
  const tokenPrefix = tokenValue.slice(0, 12);
  await env.DB
    .prepare("INSERT OR REPLACE INTO external_api_tokens (token_hash, token_prefix, name, scopes, status, created_at, last_used_at) VALUES (?, ?, ?, ?, 'active', ?, NULL)")
    .bind(tokenHash, tokenPrefix, name, scopes.join(","), createdAt)
    .run();
  return {
    token: tokenValue,
    tokenHash,
    tokenPrefix,
    name,
    scopes,
    createdAt,
  };
}

async function deleteExternalApiToken(env, tokenHash) {
  await ensureExternalTokenTable(env);
  const normalizedHash = String(tokenHash || "").trim();
  if (!normalizedHash) throw new HttpError("缺少 token 标识", 400);
  await env.DB.prepare("DELETE FROM external_api_tokens WHERE token_hash = ?").bind(normalizedHash).run();
}

async function requireExternalApiToken(request, env, scope) {
  await ensureExternalTokenTable(env);
  const authorization = String(request.headers.get("authorization") || "");
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : "";
  if (!token || !token.startsWith(EXTERNAL_TOKEN_PREFIX)) {
    throw new HttpError("缺少有效的外部 API Token", 401);
  }
  const tokenHash = sha256(token);
  const row = await env.DB
    .prepare("SELECT token_hash, token_prefix, name, scopes, status FROM external_api_tokens WHERE token_hash = ?")
    .bind(tokenHash)
    .first();
  if (!row || String(row.status || "") !== "active") {
    throw new HttpError("外部 API Token 无效", 401);
  }
  const scopes = parseExternalScopes(row.scopes);
  if (scope && !scopes.includes(String(scope))) {
    throw new HttpError("当前 Token 没有这个接口权限", 403);
  }
  await env.DB
    .prepare("UPDATE external_api_tokens SET last_used_at = ? WHERE token_hash = ?")
    .bind(new Date().toISOString(), tokenHash)
    .run();
  return {
    tokenHash,
    tokenPrefix: String(row.token_prefix || ""),
    name: String(row.name || ""),
    scopes,
  };
}

async function readProfileObject(env, email, user, key, fallback) {
  const prefix = String(user?.profile_prefix || safeUserPrefix(user?.name || email.split("@")[0], email));
  if (env.PROFILES_BUCKET) {
    try {
      const object = await env.PROFILES_BUCKET.get(`users/${prefix}/${key}`);
      if (object) {
        const raw = await object.text();
        return JSON.parse(raw);
      }
    } catch {
      // fall through to D1-backed JSON
    }
  }
  try {
    const row = await env.DB
      .prepare("SELECT json_value FROM profile_objects WHERE email = ? AND object_key = ?")
      .bind(email, key)
      .first();
    return row?.json_value ? JSON.parse(row.json_value) : fallback;
  } catch {
    return fallback;
  }
}

function userDefaultProfile(email, user) {
  const now = new Date().toISOString();
  const resolvedName = String(user?.name || email.split("@")[0] || "访客").trim() || "访客";
  return {
    email,
    name: resolvedName,
    avatarSeed: email || resolvedName,
    createdAt: String(user?.created_at || now),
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
  if (!user) return null;
  return {
    email: normalizeEmail(user.email || ""),
    name: String(user.name || ""),
    createdAt: String(user.created_at || ""),
    updatedAt: String(user.updated_at || ""),
    verifiedAt: String(user.verified_at || ""),
    profilePrefix: String(user.profile_prefix || ""),
  };
}

function adminEmails(env) {
  return uniqueStrings(
    String(env.ADMIN_EMAILS || "mail@bndsfbr.top,fuborui2009@126.com,neuraljunction@163.com,admin@njai.tech")
      .split(/[\s,]+/)
      .map((entry) => normalizeEmail(entry))
      .filter(Boolean),
  );
}

function normalizeTagsOutput(tags) {
  if (Array.isArray(tags)) {
    return uniqueStrings(tags.map((entry) => String(entry || "").trim()));
  }
  return uniqueStrings(String(tags || "").split(/[,，]/).map((entry) => entry.trim()));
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
        try {
          return JSON.parse(text.slice(start, index + 1));
        } catch {
          return null;
        }
      }
    }
  }
  return null;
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

function safeUserPrefix(name, email) {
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

function sha256(value) {
  return createHash("sha256").update(String(value)).digest("hex");
}

function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(String(password), salt, 64).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

function verifyPassword(password, passwordHash) {
  const [scheme, salt, hash] = String(passwordHash || "").split("$");
  if (scheme !== "scrypt" || !salt || !hash) return false;
  const derived = scryptSync(String(password), salt, 64);
  const expected = Buffer.from(hash, "hex");
  return expected.length === derived.length && timingSafeEqual(expected, derived);
}

async function parseJson(request) {
  return request.json().catch(() => ({}));
}

function allowedOrigin(request, env) {
  const origin = String(request.headers.get("origin") || "").trim();
  const allowList = new Set(
    [
      String(env.PUBLIC_SITE_ORIGIN || "").trim(),
      String(env.PUBLIC_SITE_WWW_ORIGIN || "").trim(),
      String(env.PUBLIC_ADMIN_ORIGIN || "").trim(),
      "http://127.0.0.1:6001",
      "http://localhost:6001",
      "http://127.0.0.1:8787",
      "http://localhost:8787",
    ].filter(Boolean),
  );
  return allowList.has(origin) ? origin : String(env.PUBLIC_SITE_ORIGIN || "*");
}

function withCors(response, request, env) {
  const headers = new Headers(response.headers);
  headers.set("access-control-allow-origin", allowedOrigin(request, env));
  headers.set("access-control-allow-methods", "GET,POST,PATCH,DELETE,OPTIONS");
  headers.set("access-control-allow-headers", "Content-Type, Authorization");
  headers.set("access-control-max-age", "86400");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function json(payload, status, request, env) {
  return withCors(
    new Response(JSON.stringify(payload, null, 2), {
      status,
      headers: JSON_CONTENT_TYPE,
    }),
    request,
    env,
  );
}

function html(markup, status, request, env) {
  return withCors(
    new Response(markup, {
      status,
      headers: HTML_CONTENT_TYPE,
    }),
    request,
    env,
  );
}

function resolvePublicApiOrigin(env) {
  return String(env.PUBLIC_API_ORIGIN || "https://api.njai.tech").replace(/\/$/, "");
}

function redirectToApiHost(url, env) {
  const apiOrigin = resolvePublicApiOrigin(env);
  return new Response(null, {
    status: 308,
    headers: {
      location: `${apiOrigin}${url.pathname}${url.search}`,
      "cache-control": "public, max-age=300",
    },
  });
}

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderApiDocsPage(env) {
  const apiBase = resolvePublicApiOrigin(env);
  const adminBase = String(env.PUBLIC_ADMIN_ORIGIN || "https://admin.njai.tech").replace(/\/$/, "");
  const capabilitiesUrl = `${apiBase}/api/external/capabilities`;
  const extractUrl = `${apiBase}/api/external/extract-article`;
  const transcribeUrl = `${apiBase}/api/external/transcribe-media`;
  return `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Neural Junction API 文档</title>
    <style>
      :root {
        color-scheme: light;
        --bg: #f3eee5;
        --panel: rgba(255, 252, 246, 0.9);
        --ink: #211b16;
        --muted: #6e6258;
        --line: rgba(73, 52, 31, 0.12);
        --accent: #234f7d;
        --accent-soft: rgba(35, 79, 125, 0.1);
        --shadow: 0 18px 50px rgba(74, 57, 38, 0.08);
      }
      * { box-sizing: border-box; }
      body {
        margin: 0;
        font-family: ui-serif, Georgia, "Songti SC", "Noto Serif SC", serif;
        background:
          radial-gradient(circle at top right, rgba(35, 79, 125, 0.12), transparent 28%),
          radial-gradient(circle at left 20%, rgba(170, 121, 76, 0.14), transparent 26%),
          var(--bg);
        color: var(--ink);
      }
      .wrap {
        max-width: 980px;
        margin: 0 auto;
        padding: 40px 20px 72px;
      }
      .hero, .card {
        background: var(--panel);
        border: 1px solid var(--line);
        border-radius: 28px;
        box-shadow: var(--shadow);
      }
      .hero {
        padding: 28px;
        margin-bottom: 20px;
      }
      .eyebrow {
        margin: 0 0 10px;
        font: 600 12px/1.2 ui-monospace, SFMono-Regular, Menlo, monospace;
        letter-spacing: 0.18em;
        text-transform: uppercase;
        color: var(--muted);
      }
      h1, h2, h3 { margin: 0; }
      h1 {
        font-size: clamp(32px, 4vw, 52px);
        line-height: 1;
        margin-bottom: 12px;
      }
      p {
        margin: 0;
        line-height: 1.75;
        color: var(--muted);
      }
      .lead {
        max-width: 760px;
        font-size: 16px;
      }
      .chips {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
        margin-top: 18px;
      }
      .chip {
        display: inline-flex;
        align-items: center;
        padding: 10px 14px;
        border-radius: 999px;
        background: var(--accent-soft);
        color: var(--accent);
        font: 600 13px/1.2 ui-sans-serif, -apple-system, BlinkMacSystemFont, sans-serif;
      }
      .grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
        gap: 16px;
      }
      .card {
        padding: 24px;
      }
      .card + .card, .grid + .card, .hero + .grid {
        margin-top: 0;
      }
      .section {
        margin-top: 16px;
      }
      ul {
        margin: 14px 0 0;
        padding-left: 18px;
        color: var(--ink);
      }
      li { margin: 8px 0; line-height: 1.7; }
      code, pre {
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      }
      code.inline {
        padding: 2px 7px;
        border-radius: 999px;
        background: rgba(33, 27, 22, 0.06);
      }
      pre {
        margin: 14px 0 0;
        padding: 16px;
        overflow: auto;
        border-radius: 18px;
        background: #171411;
        color: #f5efe6;
        line-height: 1.55;
        font-size: 13px;
      }
      .endpoint {
        margin-top: 14px;
        padding-top: 14px;
        border-top: 1px solid var(--line);
      }
      .method {
        display: inline-block;
        min-width: 56px;
        margin-right: 10px;
        padding: 6px 9px;
        border-radius: 999px;
        background: #1f4f7f;
        color: #fff;
        text-align: center;
        font: 700 12px/1 ui-monospace, SFMono-Regular, Menlo, monospace;
      }
      .note {
        margin-top: 14px;
        padding: 14px 16px;
        border-radius: 18px;
        background: rgba(170, 121, 76, 0.08);
        color: #5b4635;
      }
      a { color: var(--accent); }
      @media (max-width: 640px) {
        .wrap { padding: 20px 14px 48px; }
        .hero, .card { border-radius: 22px; padding: 20px; }
      }
    </style>
  </head>
  <body>
    <main class="wrap">
      <section class="hero">
        <p class="eyebrow">Neural Junction API</p>
        <h1>统一入口：${escapeHtml(apiBase)}</h1>
        <p class="lead">所有对外可调用接口统一收口到 <code class="inline">${escapeHtml(apiBase)}</code>。如果你误把请求打到 <code class="inline">njai.tech</code> 或 <code class="inline">admin.njai.tech</code> 的 <code class="inline">/api/*</code> 或 <code class="inline">/doc</code>，现在会自动跳转到这里。</p>
        <div class="chips">
          <span class="chip">文章提取</span>
          <span class="chip">音频/视频转写</span>
          <span class="chip">Bearer Token</span>
          <span class="chip">Worker 云端处理</span>
        </div>
      </section>

      <section class="grid">
        <article class="card">
          <h2>接入步骤</h2>
          <ul>
            <li>1. 到 <a href="${escapeHtml(adminBase)}" target="_blank" rel="noreferrer">${escapeHtml(adminBase)}</a> 登录管理员后台，创建一个外部 API Token。</li>
            <li>2. 调用时带上请求头 <code class="inline">Authorization: Bearer njx_xxx</code>。</li>
            <li>3. 文章类走 <code class="inline">/api/external/extract-article</code>，音视频文件走 <code class="inline">/api/external/transcribe-media</code>。</li>
            <li>4. 先调一次 <code class="inline">/api/external/capabilities</code>，可以拿到当前能力说明和规范 URL。</li>
          </ul>
        </article>

        <article class="card">
          <h2>鉴权与配置</h2>
          <ul>
            <li>Base URL：<code class="inline">${escapeHtml(apiBase)}</code></li>
            <li>鉴权方式：<code class="inline">Bearer Token</code></li>
            <li>Token 前缀：<code class="inline">${escapeHtml(EXTERNAL_TOKEN_PREFIX)}</code></li>
            <li>内容类型：JSON 接口用 <code class="inline">application/json</code>，转写接口用 <code class="inline">multipart/form-data</code></li>
          </ul>
          <div class="note">站内私有接口例如 <code class="inline">/api/auth/*</code>、<code class="inline">/api/sync/*</code> 给 njai 自己页面使用。第三方接入优先只看下面这组 <code class="inline">/api/external/*</code>。</div>
        </article>
      </section>

      <section class="card section">
        <h2>公开接口</h2>

        <div class="endpoint">
          <h3><span class="method">GET</span>/api/external/capabilities</h3>
          <p>返回当前对外开放的能力、URL、鉴权方式和支持类型。适合作为接入前的自检接口。</p>
          <pre>curl -sS ${escapeHtml(capabilitiesUrl)}</pre>
        </div>

        <div class="endpoint">
          <h3><span class="method">POST</span>/api/external/extract-article</h3>
          <p>输入公众号链接、抖音分享文案、B 站分享文案或普通网页链接，返回提取后的正文、标题、来源和媒体类型。</p>
          <pre>curl -sS ${escapeHtml(extractUrl)} \\
  -H 'Authorization: Bearer njx_your_token' \\
  -H 'Content-Type: application/json' \\
  -d '{
    "input": "https://mp.weixin.qq.com/s/xxxx 或 抖音分享文案"
  }'</pre>
        </div>

        <div class="endpoint">
          <h3><span class="method">POST</span>/api/external/transcribe-media</h3>
          <p>上传本地音频或视频文件，返回转写文本。适合录音、会议音频、短视频和操作演示。</p>
          <pre>curl -sS ${escapeHtml(transcribeUrl)} \\
  -H 'Authorization: Bearer njx_your_token' \\
  -F 'file=@/absolute/path/demo.mp4'</pre>
        </div>
      </section>

      <section class="grid section">
        <article class="card">
          <h2>支持的输入</h2>
          <ul>
            <li>微信公众号文章链接</li>
            <li>抖音分享文案或视频链接</li>
            <li>B 站分享文案或视频链接</li>
            <li>普通网页文章链接</li>
            <li>本地音频 / 视频文件上传</li>
          </ul>
        </article>

        <article class="card">
          <h2>返回与错误</h2>
          <ul>
            <li>成功响应通常包含 <code class="inline">ok: true</code>。</li>
            <li>鉴权失败通常是 <code class="inline">401</code> 或 <code class="inline">403</code>。</li>
            <li>输入不合法通常是 <code class="inline">400</code>。</li>
            <li>上游平台或转写服务临时波动时，可能返回 <code class="inline">5xx</code>，建议调用方做一次幂等重试。</li>
          </ul>
        </article>
      </section>

      <section class="card section">
        <h2>JavaScript 示例</h2>
        <pre>const token = "njx_your_token";

const result = await fetch("${escapeHtml(extractUrl)}", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "Authorization": \`Bearer \${token}\`,
  },
  body: JSON.stringify({
    input: "https://www.douyin.com/video/7446304048745172236",
  }),
}).then((res) => res.json());

console.log(result);</pre>
      </section>
    </main>
  </body>
</html>`;
}

class HttpError extends Error {
  constructor(message, status = 500) {
    super(message);
    this.name = "HttpError";
    this.status = status;
  }
}
