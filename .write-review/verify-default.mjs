import { chromium } from "playwright";

const base = "http://127.0.0.1:30141";
const browser = await chromium.launch({ channel: "chrome" });

async function probe(colorScheme) {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 }, locale: "zh-CN", colorScheme });
  const page = await ctx.newPage();
  await page.goto(base, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(3500);
  const out = await page.evaluate(() => {
    const cs = getComputedStyle(document.documentElement);
    return {
      theme: document.documentElement.dataset.theme,
      darkClass: document.documentElement.classList.contains("dark"),
      stored: localStorage.getItem("pi-theme"),
      bg: cs.getPropertyValue("--bg").trim(),
      border: cs.getPropertyValue("--border").trim(),
      radiusCard: cs.getPropertyValue("--radius-card").trim(),
      serif: cs.getPropertyValue("--font-serif").trim().slice(0, 40),
      bodyFont: getComputedStyle(document.body).fontFamily.split(",")[0],
    };
  });
  // A saved preference must win over the new default.
  await page.evaluate(() => localStorage.setItem("pi-theme", "light"));
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2500);
  const saved = await page.evaluate(() => ({
    theme: document.documentElement.dataset.theme,
    bg: getComputedStyle(document.documentElement).getPropertyValue("--bg").trim(),
  }));
  await ctx.close();
  return { colorScheme, fresh: out, withSavedLight: saved };
}

console.log(JSON.stringify([await probe("light"), await probe("dark")], null, 1));
await browser.close();
