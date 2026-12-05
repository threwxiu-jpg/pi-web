import { chromium } from "playwright";

const base = "http://127.0.0.1:30141";
const browser = await chromium.launch({ channel: "chrome" });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: "zh-CN", colorScheme: "light", reducedMotion: "reduce" });
await context.addInitScript(() => localStorage.setItem("pi-theme", "editorial"));
const page = await context.newPage();
await page.goto(base, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(2000);

// CSS is global: inject a synthetic markdown surface and read the computed result.
const probe = await page.evaluate(() => {
  const host = document.createElement("div");
  host.className = "markdown-body";
  host.style.padding = "24px";
  host.innerHTML = `
    <h2>Heading two</h2>
    <p>Body copy with <code class="markdown-inline-code">inline()</code> and a <a href="#">link</a>.</p>
    <div class="markdown-code-block"><pre><code>x = 1</code></pre></div>
    <blockquote><p>Quote</p></blockquote>
    <div class="config-section-title">SECTION LABEL</div>
    <button type="button">Primary action</button>`;
  document.body.appendChild(host);
  const cs = (sel, ...props) => {
    const el = host.querySelector(sel);
    if (!el) return { missing: sel };
    const s = getComputedStyle(el);
    return Object.fromEntries(props.map((p) => [p, s.getPropertyValue(p)]));
  };
  const root = getComputedStyle(document.documentElement);
  const result = {
    h2: cs("h2", "font-family", "font-weight", "line-height", "letter-spacing"),
    p: cs("p", "font-family", "font-size", "line-height"),
    inlineCode: cs(".markdown-inline-code", "border-radius", "font-family"),
    codeBlock: cs(".markdown-code-block", "border-radius"),
    quote: cs("blockquote", "border-left", "border-radius", "font-family", "font-style", "padding-left", "margin-top"),
    label: cs(".config-section-title", "letter-spacing", "font-weight", "text-transform"),
    button: cs("button", "border-radius", "background-color", "color"),
    radiusTokens: ["control", "card", "pill"].map((k) => [k, root.getPropertyValue(`--radius-${k}`).trim()]),
    serifToken: root.getPropertyValue("--font-serif").trim().slice(0, 40),
    selectionColor: (() => {
      const s = [...document.styleSheets].flatMap((sh) => { try { return [...sh.cssRules]; } catch { return []; } });
      const rule = s.find((r) => r.selectorText && r.selectorText.includes("editorial") && r.selectorText.includes("::selection"));
      return rule ? rule.cssText.slice(0, 120) : null;
    })(),
  };
  host.remove();
  return result;
});
console.log(JSON.stringify(probe, null, 1));
await browser.close();
