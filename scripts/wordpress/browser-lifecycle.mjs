import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";

const secretDir = "/home/ubuntu/.local/share/provisional-field-notes/wordpress";
const runId = process.env.WP_BROWSER_RUN_ID;
if (!runId || !/^[A-Za-z0-9_-]+$/.test(runId)) {
  throw new Error("Set WP_BROWSER_RUN_ID so this run cannot overwrite earlier screenshots");
}
const outDir = `/workspace/artifacts/wordpress/runs/${runId}`;
mkdirSync(outDir, { recursive: true });
const sentence = "Browser lifecycle sentence. Fixture contributor draft.";
const contributorPassword = readFileSync(`${secretDir}/contributor-password`, "utf8").trim();
const editorPassword = readFileSync(`${secretDir}/editor-password`, "utf8").trim();
const base = "http://127.0.0.1:8743";
const steps = [];

function assertNoSecret(text) {
  if (text.includes(contributorPassword) || text.includes(editorPassword)) {
    throw new Error("refusing to save a page that contains a fixture password");
  }
}

async function shot(page, file) {
  const html = await page.content();
  assertNoSecret(html);
  await page.screenshot({ path: `${outDir}/${file}` });
  return `artifacts/wordpress/runs/${runId}/${file}`;
}

async function login(page, user, password) {
  await page.goto(`${base}/wp-login.php`, { waitUntil: "domcontentloaded" });
  await page.fill("#user_login", user);
  await page.fill("#user_pass", password);
  await page.click("#wp-submit");
  await page.waitForURL(/wp-admin/, { timeout: 20000 });
}

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await context.newPage();
let draftId = null;

try {
  await login(page, "fixture-contributor", contributorPassword);
  await page.goto(`${base}/wp-admin/post-new.php`, { waitUntil: "networkidle", timeout: 30000 });
  const welcome = page.getByRole("dialog");
  if (await welcome.count()) {
    await page.getByRole("button", { name: "Close" }).first().click();
  }
  const canvas = page.frameLocator("iframe[name='editor-canvas']");
  const title = canvas.getByLabel("Add title");
  await title.waitFor({ timeout: 20000 });
  await title.fill("Browser lifecycle draft");
  await title.press("Enter");
  await page.keyboard.type(sentence);
  steps.push({ id: "contributor_writes_draft", status: "PASS", evidence: await shot(page, "lifecycle-contributor-editor.png") });
  await page.getByRole("button", { name: "Save draft" }).click();
  await page.waitForTimeout(1500);
  draftId = new URL(page.url()).searchParams.get("post");

  await page.getByRole("button", { name: "View", exact: true }).click();
  const preview = page.getByRole("menuitem", { name: /Preview/ }).first();
  const popupPromise = context.waitForEvent("page", { timeout: 8000 }).catch(() => null);
  await preview.click({ timeout: 10000 });
  const popup = await popupPromise;
  const previewLink = page.getByRole("link", { name: /Preview in new tab/ }).first();
  async function readPreview(target) {
    await target.waitForURL((url) => url.href !== "about:blank", { timeout: 15000 }).catch(() => {});
    await target.waitForLoadState("load");
    try {
      await target.waitForFunction(
        (expected) => {
          const text = document.body ? document.body.innerText : "";
          return text.includes(expected);
        },
        sentence,
        { timeout: 10000 },
      );
    } catch {
      // Record whatever document is present, including a stuck "Generating preview…" shell.
    }
    const frames = [];
    for (const frame of target.frames()) {
      let text = "";
      try {
        text = await frame.locator("body").innerText({ timeout: 5000 });
      } catch {
        text = "";
      }
      assertNoSecret(text);
      frames.push({
        url: frame.url().replace(/preview_nonce=[^&]+/, "preview_nonce=[redacted]"),
        hasSentence: text.includes(sentence),
        excerpt: text.slice(0, 240),
      });
    }
    return frames;
  }
  if (popup) {
    const frames = await readPreview(popup);
    writeFileSync(`${outDir}/preview-target.json`, JSON.stringify({ kind: "popup", frames }, null, 2));
    const hasSentence = frames.some((frame) => frame.hasSentence);
    await popup.screenshot({ path: `${outDir}/lifecycle-contributor-preview.png` });
    await popup.close();
    steps.push({
      id: "contributor_previews_draft",
      status: hasSentence ? "PASS" : "FAIL",
      detail: hasSentence
        ? "The typed sentence is in a preview frame. The earlier FAIL read only the top body before frame text was collected."
        : "The typed sentence is not in any preview frame. Saved pending content is a separate check.",
      evidence: `artifacts/wordpress/runs/${runId}/lifecycle-contributor-preview.png`,
      target: `artifacts/wordpress/runs/${runId}/preview-target.json`,
    });
  } else if (await previewLink.count()) {
    const href = await previewLink.getAttribute("href");
    const previewPage = await context.newPage();
    await previewPage.goto(href, { waitUntil: "domcontentloaded" });
    const frames = await readPreview(previewPage);
    writeFileSync(`${outDir}/preview-target.json`, JSON.stringify({ kind: "link", href, frames }, null, 2));
    const hasSentence = frames.some((frame) => frame.hasSentence);
    await previewPage.screenshot({ path: `${outDir}/lifecycle-contributor-preview.png` });
    await previewPage.close();
    steps.push({
      id: "contributor_previews_draft",
      status: hasSentence ? "PASS" : "FAIL",
      detail: "Checked every frame of the preview document for the typed sentence.",
      evidence: `artifacts/wordpress/runs/${runId}/lifecycle-contributor-preview.png`,
      target: `artifacts/wordpress/runs/${runId}/preview-target.json`,
    });
  } else {
    steps.push({ id: "contributor_previews_draft", status: "BLOCKED", detail: "Preview link was not shown." });
  }

  const submit = page.getByRole("button", { name: /submit for review/i }).first();
  if (await submit.count()) {
    await submit.click();
    const confirm = page.getByRole("button", { name: /Submit for review|Submit/ }).last();
    if (await confirm.count()) await confirm.click();
    await page.waitForTimeout(1000);
    steps.push({ id: "contributor_submits_for_review", status: "PASS", evidence: await shot(page, "lifecycle-contributor-submitted.png") });
  } else {
    steps.push({ id: "contributor_submits_for_review", status: "BLOCKED", detail: "Submit for review control was not found. API submission is not substituted." });
  }
  draftId = new URL(page.url()).searchParams.get("post");
} catch (error) {
  steps.push({ id: "contributor_browser_editor", status: "BLOCKED", detail: String(error).slice(0, 400) });
}
await context.close();

const editorContext = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const editorPage = await editorContext.newPage();
try {
  await login(editorPage, "fixture-editor", editorPassword);
  if (!draftId) throw new Error("no draft id from contributor editor");
  await editorPage.goto(`${base}/wp-admin/post.php?post=${draftId}&action=edit`, { waitUntil: "networkidle", timeout: 30000 });
  const body = await editorPage.content();
  assertNoSecret(body);
  const seesDraft = body.includes("Browser lifecycle draft");
  steps.push({
    id: "editor_opens_pending_in_editor",
    status: seesDraft ? "PASS" : "FAIL",
    evidence: await shot(editorPage, "lifecycle-editor-review.png"),
  });
  const overlay = editorPage.locator(".components-modal__screen-overlay");
  const publishButton = editorPage.locator(".editor-post-publish-button__button").first();
  await overlay.or(publishButton).first().waitFor({ timeout: 15000 });
  if (await overlay.count()) {
    await overlay.getByText("Take over", { exact: true }).click();
    await overlay.waitFor({ state: "hidden", timeout: 8000 });
  }
  const publish = editorPage.locator(".editor-post-publish-button__button").first();
  let publishReady = false;
  try {
    await publish.waitFor({ state: "visible", timeout: 10000 });
    publishReady = true;
  } catch {
    steps.push({
      id: "editor_publishes_in_browser",
      status: "BLOCKED",
      detail: "The editor Publish control was not visible after the post lock. REST publication is not used as a substitute.",
    });
  }
  if (publishReady) {
    await publish.click();
    const confirm = editorPage.locator(".editor-post-publish-button").last();
    await confirm.click();
    await editorPage.waitForTimeout(1500);
    const after = await editorPage.locator("body").innerText();
    assertNoSecret(after);
    steps.push({
      id: "editor_publishes_in_browser",
      status: /Published|post published|is now live/i.test(after) ? "PASS" : "UNTESTED",
      detail: "Clicked the editor Publish control. Status is PASS only if the editor UI confirmed publication.",
      evidence: await shot(editorPage, "lifecycle-editor-publish.png"),
    });
  }
} catch (error) {
  steps.push({ id: "editor_browser_review", status: "BLOCKED", detail: String(error).slice(0, 400) });
}
await editorContext.close();
await browser.close();

const blocked = steps.some((step) => step.status === "BLOCKED" || step.status === "UNTESTED" || step.status === "FAIL");
writeFileSync(
  `${outDir}/browser-lifecycle.json`,
  JSON.stringify({
    runId,
    reviewClass: "CLOUD_RUN",
    independentSpecialistReview: "PENDING",
    apiIsNotThisProof: true,
    expectedSentence: sentence,
    draftId,
    steps,
    overall: blocked ? "PARTIAL" : "OBSERVED",
  }, null, 2),
);
console.log(JSON.stringify(steps.map((step) => ({ id: step.id, status: step.status }))));
