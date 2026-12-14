import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";

const shots = "/workspace/artifacts/wordpress/runs/preview-urls";
const store = "/cursor/stores/self/ui-current";
mkdirSync(shots, { recursive: true });
mkdirSync(store, { recursive: true });
const base = "http://127.0.0.1:8743";
const pages = [
  ["home", "/"],
  ["article", "/nextjs-app-router-cookies-prerender/"],
  ["login", "/wp-login.php"],
];
const viewports = [
  ["desktop", 1280, 800],
  ["w390", 390, 844],
];
const browser = await chromium.launch({ headless: true });
const notes = [];
for (const [vp, width, height] of viewports) {
  const context = await browser.newContext({ viewport: { width, height } });
  const page = await context.newPage();
  for (const [name, path] of pages) {
    const response = await page.goto(base + path, { waitUntil: "networkidle" });
    const file = `${name}-${vp}.png`;
    await page.screenshot({ path: `${shots}/${file}`, fullPage: true });
    await page.screenshot({ path: `${store}/${file}`, fullPage: true });
    const layout = await page.evaluate(() => {
      const doc = document.documentElement;
      const focusable = document.querySelector("#comment, #user_login");
      return {
        overflowX: doc.scrollWidth - doc.clientWidth,
        hasComment: Boolean(document.querySelector("#comment")),
        hasFile: Boolean(document.querySelector('input[type="file"]')),
        loopbackAssets: [...document.querySelectorAll("script[src],link[href],img[src]")].filter((el) => (el.src || el.href || "").includes("127.0.0.1")).length,
      };
    });
    notes.push({ name, vp, width, status: response ? response.status() : 0, ...layout });
    if (layout.hasComment) {
      await page.focus("#comment");
      const focused = await page.evaluate(() => document.activeElement && document.activeElement.id);
      notes[notes.length - 1].commentFocused = focused === "comment";
    }
  }
  await context.close();
}
await browser.close();
writeFileSync(`${shots}/layout.json`, JSON.stringify({ emulated: true, physicalDevice: false, notes }, null, 2));
writeFileSync(`${store}/layout.json`, JSON.stringify({ emulated: true, physicalDevice: false, notes }, null, 2));
console.log(JSON.stringify(notes));
