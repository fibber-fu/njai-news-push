import { execFileSync } from "node:child_process";
import { createHash, randomBytes, scryptSync } from "node:crypto";
const API_BASE = process.argv[2] || process.env.NEURAL_JUNCTION_PUBLIC_API || "https://api.njai.tech";
const DB_NAME = "neuraljunction-auth";
const projectDir = "/Users/fuborui1/Desktop/ai-news-morning";

delete process.env.CLOUDFLARE_API_TOKEN;

const stamp = Date.now();
const email = `public-auth-smoke-${stamp}@example.com`;
const password = "SmokeTest!2026";
const name = "PublicAuthSmoke";
const prefix = `${name}-public-auth-smoke-${stamp}_at_example.com`;

try {
  await seedUser();
  const login = await api("/api/auth/login", {
    method: "POST",
    body: { account: email, password },
  });
  const token = login.token;
  if (!token) throw new Error("登录未返回 token");

  const profileA = buildProfile({
    email,
    name,
    favorites: ["url:https://example.com/a"],
    later: ["url:https://example.com/b"],
    read: ["url:https://example.com/c"],
    notes: [{ id: `note-${stamp}`, sourceId: "demo", selection: "测试句子", content: "测试笔记" }],
    highlights: [{ id: `highlight-${stamp}`, sourceId: "demo", quote: "测试摘录" }],
  });

  const saved = await api("/api/sync/profile", {
    method: "POST",
    token,
    body: { profile: profileA },
  });
  assertProfile(saved.profile, profileA, "第一次写入");

  const fetched = await api("/api/sync/profile", { token });
  assertProfile(fetched.profile, profileA, "首次读取");

  const profileB = buildProfile({
    email,
    name,
    favorites: ["url:https://example.com/a"],
    later: [],
    read: ["url:https://example.com/c"],
    notes: [],
    highlights: [],
  });

  const overwritten = await api("/api/sync/profile", {
    method: "POST",
    token,
    body: { profile: profileB },
  });
  assertProfile(overwritten.profile, profileB, "覆盖删除");

  const fetchedAfterDelete = await api("/api/sync/profile", { token });
  assertProfile(fetchedAfterDelete.profile, profileB, "删除后读取");

  console.log(JSON.stringify({
    ok: true,
    apiBase: API_BASE,
    email,
    checks: [
      "public login ok",
      "profile save ok",
      "profile overwrite-delete ok",
      "delete persisted after refetch",
    ],
  }, null, 2));
} finally {
  await cleanup();
}

async function seedUser() {
  const passwordHash = hashPassword(password);
  const now = new Date().toISOString();
  await execSql(`DELETE FROM sessions WHERE email = '${email}';`);
  await execSql(`DELETE FROM profile_objects WHERE email = '${email}';`);
  await execSql(`DELETE FROM verification_codes WHERE email = '${email}';`);
  await execSql(`DELETE FROM users WHERE email = '${email}';`);
  await execSql(
    `INSERT INTO users (email, name, name_key, password_hash, profile_prefix, created_at, updated_at, verified_at) VALUES ('${email}', '${name}', '${name.toLowerCase()}', '${passwordHash}', '${prefix}', '${now}', '${now}', '${now}');`,
  );
}

async function cleanup() {
  try { await execSql(`DELETE FROM sessions WHERE email = '${email}';`); } catch {}
  try { await execSql(`DELETE FROM profile_objects WHERE email = '${email}';`); } catch {}
  try { await execSql(`DELETE FROM verification_codes WHERE email = '${email}';`); } catch {}
  try { await execSql(`DELETE FROM users WHERE email = '${email}';`); } catch {}
}

function execSql(command) {
  return execFileSync(
    "npx",
    ["wrangler", "d1", "execute", DB_NAME, "--remote", "--command", command],
    {
      cwd: projectDir,
      stdio: ["ignore", "pipe", "pipe"],
      encoding: "utf8",
      env: process.env,
    },
  );
}

function hashPassword(input) {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(String(input), salt, 64).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

function buildProfile(overrides) {
  return {
    email,
    name,
    avatarSeed: email,
    createdAt: new Date().toISOString(),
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
    },
    preferences: {
      activeView: "all",
      query: "",
      sort: "fresh",
      onlyUnread: false,
      chatEndpoint: "",
    },
    ...overrides,
  };
}

function assertProfile(actual, expected, phase) {
  const checks = [
    ["favorites", actual.favorites, expected.favorites],
    ["later", actual.later, expected.later],
    ["read", actual.read, expected.read],
  ];
  for (const [label, a, b] of checks) {
    if (JSON.stringify(a) !== JSON.stringify(b)) {
      throw new Error(`${phase} ${label} 不一致: ${JSON.stringify(a)} !== ${JSON.stringify(b)}`);
    }
  }
  if ((actual.notes || []).length !== (expected.notes || []).length) {
    throw new Error(`${phase} notes 数量不一致`);
  }
  if ((actual.highlights || []).length !== (expected.highlights || []).length) {
    throw new Error(`${phase} highlights 数量不一致`);
  }
}

async function api(pathname, options = {}) {
  const args = [
    "-sS",
    "-X",
    options.method || "GET",
    `${API_BASE}${pathname}`,
    "-H",
    "content-type: application/json",
  ];
  if (options.token) {
    args.push("-H", `authorization: Bearer ${options.token}`);
  }
  if (options.body) {
    args.push("--data", JSON.stringify(options.body));
  }
  const raw = execFileSync("curl", args, {
    encoding: "utf8",
    env: process.env,
  });
  return JSON.parse(raw);
}
