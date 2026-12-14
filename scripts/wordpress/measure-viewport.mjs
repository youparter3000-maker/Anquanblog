import { writeFileSync } from "node:fs";
import { chromium } from "playwright";

const browser = await chromium.launch({ headless: true });
const version = browser.version();
const url = "http://127.0.0.1:8743/nextjs-app-router-cookies-prerender/";
const widths = [320, 390, 768, 1280];
const runs = [];
for (const width of widths) {
  const context = await browser.newContext({
    viewport: { width, height: 800 },
    javaScriptEnabled: false,
    isMobile: false,
    deviceScaleFactor: 1,
    hasTouch: false,
  });
  const page = await context.newPage();
  const response = await page.goto(url, { waitUntil: "load" });
  const metrics = await page.evaluate(() => {
    const bodyStyle = getComputedStyle(document.body);
    const htmlStyle = getComputedStyle(document.documentElement);
    const widest = [...document.body.querySelectorAll("pre, table, img, figure")].map((el) => ({
      tag: el.tagName,
      overflow: el.scrollWidth - el.clientWidth,
      right: Math.round(el.getBoundingClientRect().right),
    }));
    return {
      documentOverflowPx: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      bodyOverflowX: bodyStyle.overflowX,
      htmlOverflowX: htmlStyle.overflowX,
      widest,
    };
  });
  runs.push({
    viewportWidth: width,
    httpStatus: response?.status() ?? null,
    path: new URL(page.url()).pathname,
    ...metrics,
  });
  await context.close();
}
await browser.close();
const report = {
  reviewClass: "CLOUD_RUN",
  physicalDevice: false,
  browser: `Chromium ${version}`,
  method: "Separate from the preserved 401/341/53 failure. Body and html overflow-x are recorded and must not be hidden.",
  hidesOverflowOnBody: runs.some((run) => run.bodyOverflowX === "hidden" || run.htmlOverflowX === "hidden"),
  runs,
};
writeFileSync("/workspace/artifacts/wordpress/viewport-after-containment.json", JSON.stringify(report, null, 2));
console.log(JSON.stringify(runs.map((run) => ({ width: run.viewportWidth, overflow: run.documentOverflowPx, body: run.bodyOverflowX, path: run.path }))));
