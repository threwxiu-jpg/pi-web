
import { chromium } from "playwright";
const b = await chromium.launch({ channel: "chrome" });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
await p.goto("http://127.0.0.1:30141", { waitUntil: "domcontentloaded" });
await p.waitForTimeout(2500);
console.log(JSON.stringify(await p.evaluate(() => ({
  buttons: [...document.querySelectorAll("button")].slice(0, 25).map(x => x.getAttribute("aria-label") || x.getAttribute("title") || x.textContent?.trim().slice(0, 20)),
  headText: document.body.innerText.slice(0, 300),
})), null, 1));
await p.screenshot({ path: "/tmp/editorial-shots/initial-1440.png" });
await b.close();
