import { execFile } from "node:child_process";
import process from "node:process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const siteBase = String(process.argv[2] || "https://njai.tech").replace(/\/$/, "");
const workerBase = String(process.argv[3] || "").replace(/\/$/, "");

async function assertOk(url, label) {
  const { stdout } = await execFileAsync("curl", ["-sS", "-L", url], {
    maxBuffer: 8 * 1024 * 1024,
  });
  if (!String(stdout || "").trim()) {
    throw new Error(`${label} failed: empty response ${url}`);
  }
  return stdout;
}

async function main() {
  const home = await assertOk(`${siteBase}/`, "home");
  if (!/Neural Junction/i.test(home)) {
    throw new Error("home missing Neural Junction brand");
  }

  await assertOk(`${siteBase}/section.html?view=ai`, "ai section");
  await assertOk(`${siteBase}/section.html?view=news`, "news section");
  await assertOk(`${siteBase}/article.html?id=1030`, "article page");
  const admin = await assertOk(`https://admin.njai.tech/`, "admin page");
  if (!/NEURAL JUNCTION ADMIN|用户管理/i.test(admin)) {
    throw new Error("admin page missing admin shell");
  }

  if (workerBase) {
    const healthText = await assertOk(`${workerBase}/api/health`, "worker health");
    const health = JSON.parse(healthText);
    if (!health.ok) {
      throw new Error("worker health payload not ok");
    }
  }

  console.log(`Smoke check passed for ${siteBase}${workerBase ? ` and ${workerBase}` : ""}`);
}

main().catch((error) => {
  console.error(error.message || error);
  process.exitCode = 1;
});
