import { chromium } from "playwright";

const base = process.env.BASE || "http://127.0.0.1:30141";
const out = "/tmp/editorial-shots";

function contrast(a, b) {
  const parse = (hex) => {
    const h = hex.trim().replace("#", "");
    const v = h.length === 3 ? [...h].map((c) => c + c).join("") : h;
    return [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16) / 255);
  };
  const lum = (hex) =>
    parse(hex)
      .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
      .reduce((acc, c, i) => acc + c * [0.2126, 0.7152, 0.0722][i], 0);
  const [la, lb] = [lum(a), lum(b)];
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

const report = { tokens: {}, contrast: {}, layout: {}, surface: {}, misc: {} };
const browser = await chromium.launch({ channel: "chrome" });
for (const width of [1440, 390]) {
  const context = await browser.newContext({ viewport: { width, height: 900 }, locale: "zh-CN", colorScheme: "light", reducedMotion: "reduce" });
  await context.addInitScript(() => localStorage.setItem("pi-theme", "editorial"));
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(base, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2500);

  report.misc[`theme-${width}`] = await page.evaluate(() => ({
    dataTheme: document.documentElement.dataset.theme,
    darkClass: document.documentElement.classList.contains("dark"),
    colorScheme: getComputedStyle(document.documentElement).colorScheme,
    stored: localStorage.getItem("pi-theme"),
  }));

  const colors = await page.evaluate(() => {
    const s = getComputedStyle(document.documentElement);
    const keys = ["bg", "bg-panel", "bg-hover", "bg-selected", "user-bg", "assistant-bg", "tool-bg", "text", "text-muted", "text-dim", "accent", "accent-hover", "accent-contrast"];
    return Object.fromEntries(keys.map((k) => [k, s.getPropertyValue(`--${k}`).trim()]));
  });
  report.tokens[width] = colors;
  const fails = [];
  for (const fg of ["text", "text-muted", "text-dim", "accent"])
    for (const bg of ["bg", "bg-panel", "bg-hover", "bg-selected", "user-bg", "assistant-bg", "tool-bg"]) {
      const ratio = contrast(colors[fg], colors[bg]);
      if (ratio < 4.5) fails.push(`${fg}/${bg}=${ratio.toFixed(2)}`);
    }
  for (const bg of ["accent", "accent-hover"]) {
    const ratio = contrast(colors["accent-contrast"], colors[bg]);
    if (ratio < 4.5) fails.push(`accent-contrast/${bg}=${ratio.toFixed(2)}`);
  }
  report.contrast[width] = fails.length ? fails : "all >= 4.5";

  // open settings without relying on viewport-scrolling of the sidebar
  await page.evaluate(() => {
    const open = document.querySelector('button[aria-label="显示侧边栏"], button[aria-label="Show sidebar"]');
    if (open) open.click();
  });
  await page.waitForTimeout(400);
  await page.evaluate(() => {
    const settings = document.querySelector('button[aria-label="设置"], button[aria-label="Settings"]');
    settings?.click();
  });
  await page.waitForTimeout(1200);
  report.layout[width] = await page
    .locator(".settings-theme-options")
    .evaluate((group) => {
      const box = group.getBoundingClientRect();
      const names = [...group.querySelectorAll(".settings-theme-name")];
      return {
        count: names.length,
        boxRight: Math.round(box.right),
        clientWidth: document.documentElement.clientWidth,
        overflowNames: names.filter((n) => n.scrollWidth > n.clientWidth || n.scrollHeight > n.clientHeight).map((n) => n.textContent),
        offscreen: names.filter((n) => n.parentElement.getBoundingClientRect().right > box.right).map((n) => n.textContent),
        selected: [...group.querySelectorAll('input[type="radio"]')].filter((r) => r.checked).map((r) => r.getAttribute("aria-label") || r.value),
      };
    })
    .catch((e) => ({ error: String(e).slice(0, 120) }));
  await page.screenshot({ path: `${out}/settings-editorial-${width}.png`, animations: "disabled" });

  // chat surface with real content
  const sessions = await (await fetch(`${base}/api/sessions`)).json();
  const first = (sessions.sessions || sessions).map((s) => s.id || s.sessionId).filter(Boolean).slice(0, 1)[0];
  if (first) {
    await page.goto(`${base}/?session=${encodeURIComponent(first)}`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(2500);
    report.surface[width] = await page
      .locator(".markdown-body")
      .first()
      .evaluate((body) => {
        const cs = (el, prop) => (el ? getComputedStyle(el).getPropertyValue(prop) : null);
        const h = body.querySelector("h1, h2, h3");
        const quote = body.querySelector("blockquote");
        const code = body.querySelector("pre, .markdown-inline-code");
        const img = body.querySelector("img");
        return {
          bodyFont: cs(body, "font-family").slice(0, 60),
          hTag: h?.tagName ?? null,
          hFont: cs(h, "font-family")?.slice(0, 60) ?? null,
          hWeight: cs(h, "font-weight"),
          quoteRule: cs(quote, "border-left-width") || null,
          quoteStyle: cs(quote, "font-style") || null,
          codeRadius: cs(code, "border-radius") || null,
          imgRadius: cs(img, "border-radius") || null,
          bubbleRadius: cs(document.querySelector('[data-message-role="user"]'), "border-radius") || null,
        };
      })
      .catch((e) => ({ error: String(e).slice(0, 120) }));
    await page.screenshot({ path: `${out}/chat-editorial-${width}.png`, animations: "disabled" });
  }
  report.misc[`pageerrors-${width}`] = errors.slice(0, 5);
  await context.close();
}
await browser.close();
console.log(JSON.stringify(report, null, 1));
