/**
 * 完整更新部署脚本
 * 生成内容 → 更新本地文件 → 同步路由 → 部署到 Cloudflare
 *
 * 用法:
 *   node scripts/update-and-deploy.mjs              # 更新所有（AI + 新闻）
 *   node scripts/update-and-deploy.mjs --ai         # 只更新 AI
 *   node scripts/update-and-deploy.mjs --news        # 只更新新闻
 */

import { spawn } from "node:child_process";
import path from "node:path";
import fs from "node:fs/promises";

const ROOT_DIR = "/Users/fuborui1/Desktop/ai-news-morning";

const args = process.argv.slice(2);
const mode = args.find((a) => a.startsWith("--"))?.split("=")[1] || "all";

async function main() {
  console.log("🚀 开始更新流程...");
  console.log(`   模式: ${mode}`);
  console.log("");

  const startTime = Date.now();

  try {
    // 1. 生成内容
    if (mode === "all" || mode === "ai") {
      console.log("=" .repeat(50));
      console.log("🤖 步骤 1: 生成 AI 内容");
      console.log("=".repeat(50));
      await runScript("node", [path.join(ROOT_DIR, "scripts/generate-ai-content.mjs")]);
      console.log("");
    }

    if (mode === "all" || mode === "news") {
      console.log("=".repeat(50));
      console.log("📰 步骤 2: 生成新闻内容");
      console.log("=".repeat(50));
      await runScript("node", [path.join(ROOT_DIR, "scripts/generate-news-content.mjs")]);
      console.log("");
    }

    // 2. 同步路由
    console.log("=".repeat(50));
    console.log("🔗 步骤 3: 同步内容路由");
    console.log("=".repeat(50));
    await runScript("node", [path.join(ROOT_DIR, "scripts/sync-ai-insights-routes.mjs")]);
    console.log("");

    // 3. 部署到 Cloudflare
    console.log("=".repeat(50));
    console.log("☁️ 步骤 4: 部署到 Cloudflare Pages");
    console.log("=".repeat(50));
    await runScript("bash", [path.join(ROOT_DIR, "scripts/deploy-pages.sh")]);
    console.log("");

    // 4. 验证部署
    console.log("=".repeat(50));
    console.log("✅ 步骤 5: 验证部署");
    console.log("=".repeat(50));
    await runScript("node", [path.join(ROOT_DIR, "scripts/smoke-public.mjs")]);
    console.log("");

    const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
    console.log("=".repeat(50));
    console.log(`✅ 更新完成！耗时 ${elapsed} 秒`);
    console.log("=".repeat(50));
    console.log("");
    console.log("🌐 网站已更新:");
    console.log("   https://njai.tech");

  } catch (error) {
    console.error("❌ 更新失败:", error.message);
    process.exitCode = 1;
  }
}

function runScript(command, args) {
  return new Promise((resolve, reject) => {
    const proc = spawn(command, args, {
      cwd: ROOT_DIR,
      stdio: "inherit",
      shell: true,
    });

    proc.on("close", (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`${command} ${args.join(" ")} exited with code ${code}`));
      }
    });

    proc.on("error", reject);
  });
}

main();
