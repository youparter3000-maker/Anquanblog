import { writeFileSync } from "node:fs";
import { chromium } from "playwright";

const out = process.argv[2];
if (!out) throw new Error("output path required");
const browser = await chromium.launch({ headless: true });
const url = "http://127.0.0.1:8743/nextjs-app-router-cookies-prerender/";
const runs = [];
for (const width of [320, 390, 768, 1280]) {
  const context = await browser.newContext({
    viewport: { width, height: 800 },
    javaScriptEnabled: false,
    isMobile: false,
    deviceScaleFactor: 1,
    hasTouch: false,
  });
  const page = await context.newPage();
  await page.goto(url, { waitUntil: "load" });
  const metrics = await page.evaluate(() => {
    const visible = (selector) => {
      const el = document.querySelector(selector);
      if (!el) return { present: false };
      const style = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      return {
        present: true,
        display: style.display,
        visibility: style.visibility,
        text: (el.innerText || "").slice(0, 80),
        boxHeight: Math.round(rect.height),
        localOverflowPx: el.scrollWidth - el.clientWidth,
      };
    };
    return {
      path: location.pathname,
      documentOverflowPx: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      bodyOverflowX: getComputedStyle(document.body).overflowX,
      htmlOverflowX: getComputedStyle(document.documentElement).overflowX,
      pre: visible("pre"),
      table: visible("table"),
      tableScroll: visible(".table-scroll"),
    };
  });
  runs.push({ viewportWidth: width, ...metrics });
  await context.close();
}
await browser.close();
const report = {
  reviewClass: "CLOUD_RUN",
  physicalDevice: false,
  browser: `Chromium ${browser.version()}`,
  doesNotReplaceFailure: "artifacts/wordpress/viewport-overflow-failure.json",
  runs,
};
writeFileSync(out, JSON.stringify(report, null, 2));
console.log(JSON.stringify(runs.map((run) => ({
  width: run.viewportWidth,
  overflow: run.documentOverflowPx,
  body: run.bodyOverflowX,
  pre: run.pre.present && run.pre.display !== "none" && run.pre.boxHeight > 0,
  table: run.table.present && run.table.display !== "none" && run.table.boxHeight > 0,
}))));
