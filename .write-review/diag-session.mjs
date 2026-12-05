import { chromium } from "playwright";

const base = "http://127.0.0.1:30141";
const sessions = await (await fetch(`${base}/api/sessions`)).json();
const list = sessions.sessions ?? sessions;
const s = list[0];

const browser = await chromium.launch({ channel: "chrome" });
const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: "zh-CN", colorScheme: "light" });
await context.addInitScript(() => localStorage.setItem("pi-theme", "editorial"));
const page = await context.newPage();
const reqs = [];
page.on("request", (r) => {
  const u = r.url();
  if (u.includes("/api/")) reqs.push(`${r.method()} ${new URL(u).pathname}${new URL(u).search.slice(0, 60)}`);
});
const fails = [];
page.on("requestfailed", (r) => fails.push(`${new URL(r.url()).pathname}: ${r.failure()?.errorText}`));
page.on("response", (r) => {
  if (r.url().includes("/api/sessions/") && r.status() >= 400) fails.push(`${new URL(r.url()).pathname} -> ${r.status()}`);
});

const url = `${base}/?session=${encodeURIComponent(s.id)}&cwd=${encodeURIComponent(s.cwd)}`;
await page.goto(url, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(6000);

const state = await page.evaluate(() => {
  const text = document.body.innerText.replace(/\s+/g, " ").slice(0, 400);
  return {
    url: location.href.replace(/session=[^&]+/, "session=…"),
    bodyClasses: document.body.className.slice(0, 120),
    textStart: text,
    hasMarkdown: document.querySelectorAll(".markdown-body").length,
    messageNodes: document.querySelectorAll('[class*="message"], [data-testid*="message"]').length,
    textareas: document.querySelectorAll("textarea").length,
    mainChildren: document.querySelectorAll("main *").length,
    sessionMetas: [...document.querySelectorAll("[data-session-id]")].length,
  };
});

console.log(JSON.stringify({ id: s.id, cwd: s.cwd, state, reqs: reqs.slice(-14), fails: fails.slice(0, 6) }, null, 1));
await browser.close();
