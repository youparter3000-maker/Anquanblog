import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { chromium } from "playwright";

const secretDir = "/home/ubuntu/.local/share/provisional-field-notes/wordpress";
const outDir = "/workspace/artifacts/wordpress/screenshots";
mkdirSync(outDir, { recursive: true });
const contributorPassword = readFileSync(`${secretDir}/contributor-password`, "utf8").trim();
const editorPassword = readFileSync(`${secretDir}/editor-password`, "utf8").trim();
const base = "http://127.0.0.1:8743";
const articlePath = "/nextjs-app-router-cookies-prerender/";
const records = [];

function assertNoSecret(text) {
  if (text.includes(contributorPassword) || text.includes(editorPassword)) {
    throw new Error("refusing to save a page that contains a fixture password");
  }
}

const browser = await chromium.launch({ headless: true });
const browserVersion = browser.version();
const viewports = [
  { name: "320", width: 320, height: 720 },
  { name: "390", width: 390, height: 844 },
  { name: "768", width: 768, height: 1024 },
  { name: "desktop", width: 1280, height: 800 },
];
for (const viewport of viewports) {
  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
    javaScriptEnabled: false,
    isMobile: false,
    hasTouch: false,
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();
  const response = await page.goto(base + articlePath, { waitUntil: "load" });
  const html = await page.content();
  assertNoSecret(html);
  const url = new URL(page.url());
  const file = `published-${viewport.name}-js-disabled.png`;
  await page.screenshot({ path: `${outDir}/${file}`, fullPage: true });
  const metrics = await page.evaluate(() => ({
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  }));
  records.push({
    file: `artifacts/wordpress/screenshots/${file}`,
    url: url.pathname,
    host: url.hostname,
    browser: `Chromium ${browserVersion}`,
    viewport,
    method: "Playwright Chromium viewport emulation, javaScriptEnabled false, isMobile false, deviceScaleFactor 1",
    physicalDevice: false,
    reviewClass: "CLOUD_RUN",
    httpStatus: response?.status() ?? null,
    documentOverflowPx: metrics.overflow,
  });
  await context.close();
}

async function loginAndShot(user, password, file) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, isMobile: false });
  const page = await context.newPage();
  await page.goto(base + "/wp-login.php", { waitUntil: "load" });
  await page.fill("#user_login", user);
  await page.fill("#user_pass", password);
  await page.click("#wp-submit");
  await page.waitForURL(/wp-admin/, { timeout: 15000 });
  await page.goto(base + "/wp-admin/edit.php", { waitUntil: "load" });
  const html = await page.content();
  assertNoSecret(html);
  await page.screenshot({ path: `${outDir}/${file}` });
  records.push({
    file: `artifacts/wordpress/screenshots/${file}`,
    url: "/wp-admin/edit.php",
    user,
    browser: `Chromium ${browserVersion}`,
    viewport: { width: 1280, height: 800 },
    method: "Playwright after login. Password field was not screenshotted.",
    physicalDevice: false,
    reviewClass: "CLOUD_RUN",
  });
  await context.close();
}

await loginAndShot("fixture-contributor", contributorPassword, "contributor-posts.png");
await loginAndShot("fixture-editor", editorPassword, "editor-posts.png");
await browser.close();
writeFileSync("/workspace/artifacts/wordpress/browser-records.json", JSON.stringify(records, null, 2));
console.log(JSON.stringify(records.map((item) => ({ file: item.file, url: item.url, overflow: item.documentOverflowPx ?? null }))));
