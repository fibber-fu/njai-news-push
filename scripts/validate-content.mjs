import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import process from "node:process";

const ROOT = process.cwd();

const files = [
  path.join(ROOT, "data/platform-data.js"),
  path.join(ROOT, "data/news-data.js"),
  path.join(ROOT, "ai-insights/data/platform-data.js"),
  path.join(ROOT, "ai-insights/data/news-data.js"),
];

const failures = [];
const warnings = [];

for (const file of files) {
  const payload = loadPayload(file);
  if (!payload) {
    failures.push(`${file}: 无法读取 payload`);
    continue;
  }
  if (file.endsWith("platform-data.js")) {
    validatePlatform(file, payload);
  } else {
    validateCompatibility(file, payload);
  }
}

if (warnings.length) {
  console.log("Content validation warnings:");
  for (const warning of warnings) console.log(`- ${warning}`);
}

if (failures.length) {
  console.error("Content validation failures:");
  for (const failure of failures) console.error(`- ${failure}`);
  process.exitCode = 1;
} else {
  console.log("Content validation passed.");
}

function loadPayload(file) {
  const source = fs.readFileSync(file, "utf8");
  const sandbox = { window: {} };
  vm.runInNewContext(source, sandbox);
  return sandbox.window.INFO_PLATFORM_DATA || sandbox.window.AI_NEWS_DATA || null;
}

function validatePlatform(file, payload) {
  expectArray(file, "schedule.news.windows", payload?.schedule?.news?.windows || [], ["05:30", "11:30", "17:30", "23:30"]);
  expectArray(file, "schedule.ai.windows", payload?.schedule?.ai?.windows || [], ["05:30"]);

  const liveNewsItems = [];
  for (const [feedKey, feed] of Object.entries(payload?.feeds || {})) {
    const items = Array.isArray(feed?.items) ? feed.items : [];
    items.filter((item) => String(item?.status || "") === "live").forEach((item) => {
      validateItem(file, item, feedKey, { strictLengths: true });
      if (feedKey !== "ai") liveNewsItems.push(item);
    });
  }

  if (liveNewsItems.length && !liveNewsItems.some(looksDomesticNews)) {
    failures.push(`${file}: 当前 live 新闻里至少要有 1 条国内向内容`);
  }
}

function validateCompatibility(file, payload) {
  if (!String(payload?.schedule || "").includes("05:30")) {
    failures.push(`${file}: compatibility schedule 未切到 05:30`);
  }
  const items = Array.isArray(payload?.items) ? payload.items : [];
  items.forEach((item) => validateItem(file, item, "ai", { strictLengths: false }));
}

function validateItem(file, item, feedKey, options = {}) {
  const context = `${file}#${item?.id ?? "unknown"}`;
  for (const key of ["title", "summary", "article", "sourceName", "sourceUrl", "publishedAt", "feedKey", "contentType"]) {
    if (!String(item?.[key] || "").trim()) {
      failures.push(`${context}: 缺少 ${key}`);
    }
  }

  const summary = String(item?.summary || "").trim();
  const article = String(item?.article || "").trim();
  const display = item?.display || {};
  const takeaways = Array.isArray(item?.takeaways) ? item.takeaways.filter(Boolean) : [];

  if (takeaways.length < 3) failures.push(`${context}: takeaways 少于 3 条`);
  if (!looksChinese(summary)) failures.push(`${context}: summary 中文比例不足`);
  if (!looksChinese(article)) failures.push(`${context}: article 中文比例不足`);

  const minLength = 1000;
  const idealLength = feedKey === "ai" ? 1300 : 1000;
  const articleLength = countCjk(article);
  if (articleLength < minLength) {
    failures.push(`${context}: 正文过短，当前 ${articleLength}，期望至少 ${minLength}`);
  } else if (options.strictLengths && articleLength < idealLength) {
    warnings.push(`${context}: 正文低于理想长度，当前 ${articleLength}，理想至少 ${idealLength}`);
  }
  if (articleLength > 3600) warnings.push(`${context}: 正文偏长，当前 ${articleLength}`);

  for (const key of ["cardTitle", "homeLeadSummary", "homeCompactSummary", "listSummary"]) {
    if (!String(display?.[key] || "").trim()) failures.push(`${context}: display.${key} 缺失`);
  }

  checkLengthRange(context, "display.cardTitle", display.cardTitle, 10, 36, false);
  checkLengthRange(context, "display.homeLeadSummary", display.homeLeadSummary, 50, 130, true);
  checkLengthRange(context, "display.homeCompactSummary", display.homeCompactSummary, 12, 42, true);
  checkLengthRange(context, "display.listSummary", display.listSummary, 60, 190, true);
}

function expectArray(file, label, actual, expected) {
  const normalized = JSON.stringify(actual);
  const target = JSON.stringify(expected);
  if (normalized !== target) failures.push(`${file}: ${label}=${normalized}，期望 ${target}`);
}

function checkLengthRange(context, label, value, min, max, ellipsisAllowed) {
  const text = String(value || "").trim();
  if (!text) return;
  const logicalLength = displayLength(text);
  if (logicalLength < min) warnings.push(`${context}: ${label} 偏短(${logicalLength})`);
  const hasEllipsis = /…|\.\.\.$/.test(text);
  if (logicalLength > max && !(ellipsisAllowed && hasEllipsis)) warnings.push(`${context}: ${label} 偏长(${logicalLength})`);
}

function looksChinese(text) {
  const value = String(text || "").trim();
  const cjk = countCjk(value);
  const latin = (value.match(/[A-Za-z]/g) || []).length;
  return cjk > 0 && cjk >= latin;
}

function countCjk(text) {
  return (String(text || "").match(/[\u3400-\u9fff]/g) || []).length;
}

function displayLength(text) {
  let width = 0;
  for (const char of String(text || "")) {
    if (/[\u3400-\u9fff]/.test(char)) width += 1;
    else if (/[A-Za-z0-9]/.test(char)) width += 0.55;
    else width += 0.75;
  }
  return Number(width.toFixed(2));
}

function looksDomesticNews(item) {
  const feedKey = String(item?.feedKey || "");
  const combined = [
    item?.tag,
    item?.title,
    item?.summary,
    item?.heatReason,
    item?.sourceUrl,
  ]
    .filter(Boolean)
    .join(" ");

  if (feedKey === "news") return true;
  if (/(中国|国内|北京|上海|广州|深圳|杭州|成都|武汉|重庆|香港|澳门|台湾|内地)/.test(combined)) {
    return true;
  }
  return /reuters\.com\/world\/china\//.test(combined);
}
