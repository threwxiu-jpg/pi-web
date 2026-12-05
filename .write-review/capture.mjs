import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const base = "http://127.0.0.1:30141";
const out = `${process.env.HOME}/Desktop/pi-web-editorial`;
mkdirSync(out, { recursive: true });

const sessions = await (await fetch(`${base}/api/sessions`)).json();
const list = sessions.sessions ?? sessions;
const report = { tried: [], shots: [] };

const browser = await chromium.launch({ channel: "chrome" });
const context = await browser.newContext({
  viewport: { width: 1512, height: 950 },
  deviceScaleFactor: 2,
  locale: "zh-CN",
  colorScheme: "light",
  reducedMotion: "reduce",
});
await context.addInitScript(() => localStorage.setItem("pi-theme", "editorial"));
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));

// 1. empty state / new session
await page.goto(base, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(3000);
await page.screenshot({ path: `${out}/01-new-session.png` });
report.shots.push("01-new-session.png");

// 2. a real session with the most markdown
let best = null;
for (const s of list.slice(0, 6)) {
  const url = `${base}/?session=${encodeURIComponent(s.id)}&cwd=${encodeURIComponent(s.cwd)}`;
  await page.goto(url, { waitUntil: "domcontentloaded" });
  const found = await page
    .waitForSelector(".markdown-body", { timeout: 12000 })
    .then(() => true)
    .catch(() => false);
  const stats = found
    ? await page.evaluate(() => {
        const bodies = [...document.querySelectorAll(".markdown-body")];
        return {
          blocks: bodies.length,
          chars: bodies.reduce((n, b) => n + b.textContent.length, 0),
          headings: document.querySelectorAll(".markdown-body h1, .markdown-body h2, .markdown-body h3").length,
          quotes: document.querySelectorAll(".markdown-body blockquote").length,
          code: document.querySelectorAll(".markdown-code-block, .markdown-body pre").length,
          tables: document.querySelectorAll(".markdown-table-frame, .markdown-body table").length,
          theme: document.documentElement.dataset.theme,
        };
      })
    : null;
  report.tried.push({ id: s.id, rendered: found, ...(stats ?? {}) });
  if (stats && (!best || stats.chars + stats.headings * 200 + stats.quotes * 300 + stats.code * 300 > best.score)) {
    best = { ...stats, url, score: stats.chars + stats.headings * 200 + stats.quotes * 300 + stats.code * 300 };
  }
  if (stats && stats.headings >= 3 && stats.code >= 2) break;
}

if (best) {
  await page.goto(best.url, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".markdown-body", { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${out}/02-chat.png` });
  await page.screenshot({ path: `${out}/03-chat-full.png`, fullPage: false });
  report.shots.push("02-chat.png", "03-chat-full.png");
  report.best = { ...best, url: best.url.replace(/cwd=[^&]+/, "cwd=…") };
  // scroll to a heading area for a second framing
  await page.evaluate(() => {
    const h = document.querySelector(".markdown-body h2, .markdown-body h1");
    h?.scrollIntoView({ block: "center" });
  });
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${out}/04-chat-scrolled.png` });
  report.shots.push("04-chat-scrolled.png");
}

// 3. settings panel
await page.goto(base, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(2500);
await page.evaluate(() => {
  document.querySelector('button[aria-label="显示侧边栏"], button[aria-label="Show sidebar"]')?.click();
});
await page.waitForTimeout(300);
await page.evaluate(() => {
  document.querySelector('button[aria-label="设置"], button[aria-label="Settings"]')?.click();
});
await page.waitForTimeout(1500);
await page.screenshot({ path: `${out}/05-settings.png` });
report.shots.push("05-settings.png");
await page.evaluate(() => {
  const radio = document.querySelector('.settings-theme-options input[aria-label="Editorial"], .settings-theme-options input[value="editorial"]');
  radio?.closest("label")?.scrollIntoView({ block: "center" });
});
await page.waitForTimeout(600);
await page.screenshot({ path: `${out}/06-settings-theme-row.png` });
report.shots.push("06-settings-theme-row.png");

// 4. narrow width
await page.setViewportSize({ width: 390, height: 844 });
await page.goto(base, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(2500);
await page.screenshot({ path: `${out}/07-mobile.png` });
report.shots.push("07-mobile.png");

report.pageErrors = errors.slice(0, 5);
await browser.close();
console.log(JSON.stringify(report, null, 1));
