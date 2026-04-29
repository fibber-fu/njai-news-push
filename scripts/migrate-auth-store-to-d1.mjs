import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const ROOT_DIR = "/Users/fuborui1/Desktop/ai-news-morning";
const STORE_FILE = path.join(process.env.HOME || "", "Library", "Application Support", "ai-insights", "auth-sync-store.json");
const USERS_ROOT = path.join(process.env.HOME || "", "Library", "Application Support", "ai-insights", "users");
const WORKER_DIR = path.join(ROOT_DIR, "cloudflare", "auth-api");
const DB_NAME = process.argv[2] || "neuraljunction-auth";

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

async function main() {
  const store = await readJsonFile(STORE_FILE, { users: {} });
  const sqlChunks = [
    "DELETE FROM sessions;",
    "DELETE FROM verification_codes;",
  ];

  for (const [email, rawUser] of Object.entries(store.users || {})) {
    const normalizedEmail = normalizeEmail(email);
    if (!normalizedEmail) continue;
    const user = normalizeStoredUser(normalizedEmail, rawUser);
    const profileDir = resolveUserProfileDir(normalizedEmail, user);
    const profile = await readUserProfileFromDisk(normalizedEmail, user, profileDir);
    const now = new Date().toISOString();

    sqlChunks.push(
      `INSERT OR REPLACE INTO users (email, name, name_key, password_hash, profile_prefix, created_at, updated_at, verified_at) VALUES (${sqlString(
        normalizedEmail,
      )}, ${sqlString(user.name)}, ${sqlString(user.nameKey)}, ${sqlString(user.passwordHash)}, ${sqlString(user.profilePrefix)}, ${sqlString(
        user.createdAt,
      )}, ${sqlString(now)}, ${sqlString(user.verifiedAt)});`,
    );
    sqlChunks.push(`DELETE FROM profile_objects WHERE email = ${sqlString(normalizedEmail)};`);

    const entries = buildProfileObjectEntries(profile);
    for (const [key, value] of entries) {
      sqlChunks.push(
        `INSERT OR REPLACE INTO profile_objects (email, object_key, json_value, updated_at) VALUES (${sqlString(normalizedEmail)}, ${sqlString(
          key,
        )}, ${sqlString(JSON.stringify(value))}, ${sqlString(now)});`,
      );
    }
  }

  const tempFile = path.join(os.tmpdir(), `neuraljunction-d1-migrate-${Date.now()}.sql`);
  await fs.writeFile(tempFile, `${sqlChunks.join("\n")}\n`, "utf8");
  try {
    const { stdout, stderr } = await execFileAsync(
      "npx",
      ["wrangler", "d1", "execute", DB_NAME, "--remote", "--file", tempFile],
      { cwd: WORKER_DIR, maxBuffer: 8 * 1024 * 1024 },
    );
    process.stdout.write(stdout || "");
    process.stderr.write(stderr || "");
  } finally {
    await fs.rm(tempFile, { force: true }).catch(() => {});
  }
}

function buildProfileObjectEntries(profile) {
  return [
    [PROFILE_FILES.profile, {
      email: profile.email,
      name: profile.name,
      avatarSeed: profile.avatarSeed,
      createdAt: profile.createdAt,
      preferences: profile.preferences,
    }],
    [PROFILE_FILES.favorites, profile.favorites],
    [PROFILE_FILES.later, profile.later],
    [PROFILE_FILES.read, profile.read],
    [PROFILE_FILES.notes, profile.notes],
    [PROFILE_FILES.highlights, profile.highlights],
    [PROFILE_FILES.threads, profile.promptThreads],
    [PROFILE_FILES.clipDraft, profile.clipDraft],
  ];
}

async function readUserProfileFromDisk(email, user, dirPath) {
  const defaults = userDefaultProfile(email, user);
  const [profileMeta, favorites, later, read, notes, highlights, threads, clipDraft] = await Promise.all([
    readJsonFile(path.join(dirPath, PROFILE_FILES.profile), {}),
    readJsonFile(path.join(dirPath, PROFILE_FILES.favorites), []),
    readJsonFile(path.join(dirPath, PROFILE_FILES.later), []),
    readJsonFile(path.join(dirPath, PROFILE_FILES.read), []),
    readJsonFile(path.join(dirPath, PROFILE_FILES.notes), []),
    readJsonFile(path.join(dirPath, PROFILE_FILES.highlights), []),
    readJsonFile(path.join(dirPath, PROFILE_FILES.threads), {}),
    readJsonFile(path.join(dirPath, PROFILE_FILES.clipDraft), {}),
  ]);
  return normalizeProfile({
    ...defaults,
    ...profileMeta,
    email,
    name: String(profileMeta.name || user.name || defaults.name).trim() || defaults.name,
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

function userDefaultProfile(email, user) {
  const now = new Date().toISOString();
  const resolvedName = String(user?.name || email.split("@")[0] || "访客").trim() || "访客";
  return {
    email,
    name: resolvedName,
    avatarSeed: email || resolvedName,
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

function normalizeStoredUser(email, user) {
  const source = user && typeof user === "object" ? user : {};
  const name = String(source.name || email.split("@")[0]).trim() || email.split("@")[0];
  return {
    email,
    name,
    nameKey: normalizeNameKey(source.nameKey || name),
    passwordHash: String(source.passwordHash || ""),
    profileDir: String(source.profileDir || ""),
    profilePrefix: safeUserPrefix(name, email),
    createdAt: String(source.createdAt || new Date().toISOString()),
    verifiedAt: String(source.verifiedAt || source.createdAt || new Date().toISOString()),
  };
}

function resolveUserProfileDir(email, user) {
  const stored = String(user?.profileDir || "").trim();
  if (stored) return stored;
  return path.join(USERS_ROOT, safeUserDirectoryName(user?.name || email.split("@")[0], email));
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

function safeUserPrefix(name, email) {
  return safeUserDirectoryName(name, email);
}

function normalizeEmail(value) {
  return String(value || "").trim().toLowerCase();
}

function normalizeNameKey(value) {
  return String(value || "").trim().toLowerCase();
}

function uniqueStrings(values) {
  return Array.from(new Set((Array.isArray(values) ? values : []).map((value) => String(value).trim()).filter(Boolean)));
}

async function readJsonFile(filePath, fallback) {
  try {
    const raw = await fs.readFile(filePath, "utf8");
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function sqlString(value) {
  return `'${String(value ?? "").replace(/'/g, "''")}'`;
}

main().catch((error) => {
  console.error(error.message || error);
  process.exitCode = 1;
});
