import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const base = "http://127.0.0.1:30141";
const out = `${process.env.HOME}/Desktop/pi-web-editorial`;
mkdirSync(out, { recursive: true });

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
const openings = [];
page.on("request", (r) => {
  const u = new URL(r.url());
  if (u.pathname.startsWith("/api/sessions/")) openings.push(`${r.method()} ${u.pathname}`);
});

await page.goto(base, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(4000);

// Discover what the sidebar session entries look like.
const inventory = await page.evaluate(() => {
  const counts = {};
  for (const el of document.querySelectorAll("[class]")) {
    const cls = typeof el.className === "string" ? el.className : "";
    for (const token of cls.split(/\s+/)) {
      if (/session|thread|history|conversation/i.test(token)) counts[token] = (counts[token] ?? 0) + 1;
    }
  }
  return Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 14);
});

// Click the newest real session row (.session-tree-session), not the project group.
const clicked = await page.evaluate(() => {
  const rows = [...document.querySelectorAll(".session-tree-session")];
  if (!rows.length) return { ok: false, rows: 0 };
  const row = rows[0];
  const target = row.querySelector(".session-tree-main") ?? row;
  target.scrollIntoView?.();
  target.click();
  return {
    ok: true,
    rows: rows.length,
    cls: target.className,
    text: (row.textContent ?? "").trim().slice(0, 60),
  };
});

const rendered = await page
  .waitForSelector(".markdown-body", { timeout: 20000 })
  .then(() => true)
  .catch(() => false);

const stats = rendered
  ? await page.evaluate(() => {
      const bodies = [...document.querySelectorAll(".markdown-body")];
      const h = document.querySelector(".markdown-body h1, .markdown-body h2, .markdown-body h3");
      return {
        blocks: bodies.length,
        chars: bodies.reduce((n, b) => n + b.textContent.length, 0),
        headings: document.querySelectorAll(".markdown-body h1, .markdown-body h2, .markdown-body h3").length,
        quotes: document.querySelectorAll(".markdown-body blockquote").length,
        code: document.querySelectorAll(".markdown-code-block, .markdown-body pre").length,
        tables: document.querySelectorAll(".markdown-body table").length,
        headingFont: h ? getComputedStyle(h).fontFamily.split(",")[0] : null,
        theme: document.documentElement.dataset.theme,
      };
    })
  : null;

if (rendered) {
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}/02-chat.png` });
  await page.evaluate(() => {
    const h = [...document.querySelectorAll(".markdown-body h2, .markdown-body h3")].find(
      (el) => el.getBoundingClientRect().top > 200,
    );
    h?.scrollIntoView({ block: "start" });
  });
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${out}/03-chat-scrolled.png` });
  await page.evaluate(() => {
    const q = document.querySelector(".markdown-body blockquote, .markdown-code-block");
    q?.scrollIntoView({ block: "center" });
  });
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${out}/04-chat-quote.png` });
}

console.log(JSON.stringify({ inventory, clicked, rendered, stats, openings: openings.slice(0, 4) }, null, 1));
await browser.close();
