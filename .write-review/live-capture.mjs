import { chromium } from "playwright";
import fs from "node:fs";

const OUT = "/Users/ppio-dn-365/Desktop/pi-web-editorial";
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.connectOverCDP("http://127.0.0.1:9222");
const ctx = browser.contexts()[0];
const page = ctx.pages()[0] ?? (await ctx.newPage());
await page.setViewportSize({ width: 1440, height: 900 });
await page.goto("http://127.0.0.1:30141", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(3000);

const boot = await page.evaluate(() => ({
  theme: document.documentElement.dataset.theme,
  bg: getComputedStyle(document.documentElement).getPropertyValue("--bg").trim(),
  stored: localStorage.getItem("pi-theme"),
  labels: [...document.querySelectorAll(".settings-theme-name, .sidebar-session-title")].length,
}));
await page.screenshot({ path: `${OUT}/live-01-home.png` });

// Open the first real session so the editorial chat surface is what fills the window.
const clicked = await page.evaluate(() => {
  const main = document.querySelector(".session-tree-session .session-tree-main");
  if (!main) return false;
  main.click();
  return true;
});
let chat = { rendered: false };
if (clicked) {
  chat = await page
    .waitForFunction(() => document.querySelectorAll(".markdown-body").length > 0, null, { timeout: 15000 })
    .then(() => page.evaluate(() => {
      const h = document.querySelector(".markdown-body h1, .markdown-body h2, .markdown-body h3");
      const code = document.querySelector(".markdown-code-block");
      const quote = document.querySelector(".markdown-body blockquote");
      return {
        rendered: true,
        blocks: document.querySelectorAll(".markdown-body").length,
        chars: (document.querySelector(".markdown-body")?.textContent || "").length,
        headingFont: h ? getComputedStyle(h).fontFamily.split(",")[0] : null,
        headingWeight: h ? getComputedStyle(h).fontWeight : null,
        codeRadius: code ? getComputedStyle(code).borderRadius : null,
        quoteBorder: quote ? getComputedStyle(quote).borderLeft : null,
        quoteFont: quote ? getComputedStyle(quote).fontStyle : null,
        bubbleRadius: (() => {
          const b = document.querySelector('[data-role="user"] .markdown-body')?.parentElement;
          return b ? getComputedStyle(b).borderRadius : null;
        })(),
      };
    }))
    .catch(() => ({ rendered: false }));
  await page.screenshot({ path: `${OUT}/live-02-chat.png` });
}

console.log(JSON.stringify({ boot, clicked, chat }, null, 1));
await browser.close();
