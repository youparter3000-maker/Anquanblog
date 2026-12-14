import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";

const secretDir = "/home/ubuntu/.local/share/provisional-field-notes/wordpress";
const runId = process.env.WP_BROWSER_RUN_ID;
if (!runId || !/^[A-Za-z0-9_-]+$/.test(runId)) {
  throw new Error("Set WP_BROWSER_RUN_ID");
}
const outDir = `/workspace/artifacts/wordpress/runs/${runId}`;
mkdirSync(outDir, { recursive: true });
const base = "http://127.0.0.1:8743";
const article = `${base}/nextjs-app-router-cookies-prerender/`;
const sentence = "Text comment alpha 1001 stays words.";
const reply = "Text reply beta 1001 stays words.";
const editorPassword = readFileSync(`${secretDir}/editor-password`, "utf8").trim();
const steps = [];

function add(id, ok, detail) {
  steps.push({ id, status: ok ? "PASS" : "FAIL", detail });
}

async function submit(page, text) {
  await page.goto(article, { waitUntil: "domcontentloaded" });
  await page.fill("#author", "Browser Reader");
  await page.fill("#email", "reader.browser@example.invalid");
  await page.fill("#comment", text);
  await Promise.all([
    page.waitForLoadState("domcontentloaded"),
    page.click("#submit"),
  ]);
}

const browser = await chromium.launch({ headless: true });
const visitor = await browser.newContext();
const stranger = await browser.newContext();
const editor = await browser.newContext();
const visitorPage = await visitor.newPage();
const strangerPage = await stranger.newPage();
const editorPage = await editor.newPage();

try {
  await submit(visitorPage, sentence);
  const visitorText = await visitorPage.locator("body").innerText();
  add("commenter_sees_pending_notice", /awaiting moderation/i.test(visitorText) && visitorText.includes(sentence), "commenter context after submit");
  await strangerPage.goto(article, { waitUntil: "domcontentloaded" });
  const strangerText = await strangerPage.locator("body").innerText();
  add("stranger_does_not_see_pending", !strangerText.includes(sentence), "fresh browser without the comment cookie");

  await editorPage.goto(`${base}/wp-login.php`, { waitUntil: "domcontentloaded" });
  await editorPage.fill("#user_login", "fixture-editor");
  await editorPage.fill("#user_pass", editorPassword);
  await editorPage.click("#wp-submit");
  await editorPage.waitForURL(/wp-admin/, { timeout: 20000 });
  await editorPage.goto(`${base}/wp-admin/edit-comments.php?comment_status=moderated`, { waitUntil: "domcontentloaded" });
  const row = editorPage.locator("#the-comment-list tr", { hasText: sentence });
  await row.getByRole("link", { name: "Approve", exact: true }).click();
  await editorPage.waitForTimeout(1000);
  add("editor_approves_in_admin", true, "clicked Approve on the moderated row");

  await strangerPage.goto(article, { waitUntil: "domcontentloaded" });
  const afterApprove = await strangerPage.locator("body").innerText();
  add("stranger_sees_approved_text", afterApprove.includes(sentence), "anonymous page after approval");

  await new Promise((resolve) => setTimeout(resolve, 16000));
  await strangerPage.goto(article, { waitUntil: "domcontentloaded" });
  await strangerPage.getByRole("link", { name: "Reply", exact: true }).first().click();
  await strangerPage.fill("#author", "Browser Replier");
  await strangerPage.fill("#email", "reader.reply@example.invalid");
  await strangerPage.fill("#comment", reply);
  await Promise.all([
    strangerPage.waitForLoadState("domcontentloaded"),
    strangerPage.click("#submit"),
  ]);
  const replierText = await strangerPage.locator("body").innerText();
  add("replier_sees_own_pending", /awaiting moderation/i.test(replierText) && replierText.includes(reply), "reply author context");

  const outsider = await browser.newContext();
  const outsiderPage = await outsider.newPage();
  await outsiderPage.goto(article, { waitUntil: "domcontentloaded" });
  const outsiderText = await outsiderPage.locator("body").innerText();
  add("other_reader_does_not_see_pending_reply", outsiderText.includes(sentence) && !outsiderText.includes(reply), "approved parent remains, pending reply hidden");

  await editorPage.goto(`${base}/wp-admin/edit-comments.php?comment_status=moderated`, { waitUntil: "domcontentloaded" });
  await editorPage.locator("#the-comment-list tr", { hasText: reply }).getByRole("link", { name: "Approve", exact: true }).click();
  await editorPage.waitForTimeout(1000);
  await outsiderPage.goto(article, { waitUntil: "domcontentloaded" });
  const withReply = await outsiderPage.locator("body").innerText();
  add("other_reader_sees_approved_reply", withReply.includes(reply), "anonymous page after reply approval");

  await editorPage.goto(`${base}/wp-admin/edit-comments.php?comment_status=approved`, { waitUntil: "domcontentloaded" });
  await editorPage.locator("#the-comment-list tr", { hasText: reply }).getByRole("link", { name: "Trash", exact: true }).click();
  await editorPage.waitForTimeout(1000);
  await outsiderPage.goto(article, { waitUntil: "domcontentloaded" });
  const afterTrash = await outsiderPage.locator("body").innerText();
  add("delete_hides_reply", afterTrash.includes(sentence) && !afterTrash.includes(reply), "trashed reply is gone for a reader");
  await outsider.close();
} catch (error) {
  add("browser_exception", false, String(error).slice(0, 300));
}

await browser.close();
const failed = steps.filter((step) => step.status !== "PASS").map((step) => step.id);
const report = {
  runId,
  roleSeparation: "visitor, replier, and editor are separate browser contexts",
  steps,
  failed,
  result: failed.length === 0 ? "PASS" : "FAIL",
};
writeFileSync(`${outDir}/browser-report.json`, JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify({ result: report.result, failed }));
process.exit(report.result === "PASS" ? 0 : 1);
