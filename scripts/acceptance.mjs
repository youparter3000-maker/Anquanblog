import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { parseHTML } from "linkedom";
import { absoluteUrl, resolveOrigin, TEMPORARY_ORIGIN } from "../src/lib/url-policy.mjs";
import { assessProductionUnblock, indexingPolicy } from "../src/lib/indexing-policy.mjs";

const root = process.cwd();
const criteria = [];
const acceptanceRunId = process.env.ACCEPTANCE_RUN_ID;
if (!acceptanceRunId || !/^[A-Za-z0-9_-]+$/.test(acceptanceRunId)) {
  throw new Error("Set ACCEPTANCE_RUN_ID so this run cannot overwrite historical artifacts");
}
const runRel = path.posix.join("artifacts/evidence/runs", acceptanceRunId);
const evidenceDir = path.join(root, "artifacts/evidence/runs", acceptanceRunId);
const httpDir = path.join(evidenceDir, "http");
const shotDir = path.join(evidenceDir, "screenshots");
const buildRoot = path.join(evidenceDir, "builds");
fs.mkdirSync(evidenceDir, { recursive: true });
fs.mkdirSync(httpDir, { recursive: true });
fs.mkdirSync(shotDir, { recursive: true });

function record(id, status, notes, evidence = []) {
  criteria.push({ id, status, notes, evidence });
  console.log(`${status}\t${id}`);
}

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

function sha256(file) {
  return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}

// On Windows the package runner is `npx.cmd`, and spawnSync cannot execute a
// .cmd without a shell (it fails with EINVAL). The reliable cross-platform
// way to run a local dependency's CLI is to invoke its bin script with the
// current node executable. This keeps the acceptance run reproducible on
// Windows, macOS, and Linux.
const ASTRO_BIN = path.join(root, "node_modules", "astro", "bin", "astro.mjs");

function run(command, args, env = {}, cwd = root) {
  const result = spawnSync(command, args, { cwd, env: { ...process.env, ...env }, encoding: "utf8" });
  if (result.error) {
    return {
      status: null,
      stdout: "",
      stderr: `Failed to spawn ${command}: ${result.error.message}`,
      error: result.error,
    };
  }
  return result;
}

// Runs the local astro CLI: `astro check`, `astro build`, and so on.
function runAstro(args, env = {}, cwd = root) {
  return run(process.execPath, [ASTRO_BIN, ...args], env, cwd);
}

const gitResult = run("git", ["rev-parse", "HEAD"]);
const head = (gitResult.stdout || "").trim();
if (!head) {
  console.warn("Note: git HEAD is unavailable. The release checksum criteria need a git repository.");
}
const astroVersion = JSON.parse(fs.readFileSync(path.join(root, "node_modules/astro/package.json"), "utf8")).version;

const typecheck = runAstro(["check"]);
fs.writeFileSync(path.join(evidenceDir, "typecheck.log"), `${typecheck.stdout || ""}\n${typecheck.stderr || ""}`);
record(
  "build.typecheck",
  typecheck.status === 0 ? "PASS" : "FAIL",
  typecheck.status === 0 ? "astro check exited 0" : "astro check failed",
  ["artifacts/evidence/typecheck.log"],
);

const build = runAstro(["build"]);
fs.writeFileSync(path.join(evidenceDir, "build.log"), `${build.stdout || ""}\n${build.stderr || ""}`);
record(
  "build.clean",
  build.status === 0 ? "PASS" : "FAIL",
  build.status === 0 ? "astro build exited 0 for the staging origin" : "astro build failed",
  ["artifacts/evidence/build.log"],
);
if (build.status !== 0) {
  writeManifest();
  process.exit(1);
}

const dist = path.join(root, "dist");
const articleTitle = "What next build prints when a page calls cookies()";
const articleDir = path.join(root, "src/content/articles");
const privateEntries = fs
  .readdirSync(articleDir)
  .filter((name) => name.endsWith(".md"))
  .map((name) => {
    const text = fs.readFileSync(path.join(articleDir, name), "utf8");
    return {
      file: `src/content/articles/${name}`,
      status: text.match(/^status:\s*(\S+)/m)?.[1] || "",
      slug: text.match(/^slug:\s*(\S+)/m)?.[1] || "",
      sentinel: (text.match(/(DRAFT_SENTINEL_\w+|IN_REVIEW_SENTINEL_\w+)/) || [])[1] || "",
    };
  })
  .filter((entry) => entry.status === "draft" || entry.status === "in_review");
const distText = walk(dist)
  .filter((file) => /\.(html|xml|json|txt)$/.test(file))
  .map((file) => fs.readFileSync(file, "utf8"))
  .join("\n");
const leaked = [];
for (const entry of privateEntries) {
  if (entry.slug && distText.includes(`/articles/${entry.slug}/`)) leaked.push(entry.slug);
  if (entry.sentinel && distText.includes(entry.sentinel)) leaked.push(entry.sentinel);
}
fs.writeFileSync(
  path.join(evidenceDir, "draft-enumeration.json"),
  JSON.stringify({ entries: privateEntries, leaked }, null, 2),
);
record(
  "editorial.drafts_isolated",
  privateEntries.length > 0 && leaked.length === 0 ? "PASS" : "FAIL",
  `Enumerated ${privateEntries.length} draft or in-review files. Leaks: ${leaked.join(", ") || "none"}.`,
  ["artifacts/evidence/draft-enumeration.json"],
);

function pagePathFromFile(file) {
  const rel = path.relative(dist, file).split(path.sep).join("/");
  if (rel === "index.html") return "/";
  if (rel.endsWith("/index.html")) return `/${rel.slice(0, -"index.html".length)}`;
  return `/${rel}`;
}

const htmlFiles = walk(dist).filter((file) => file.endsWith(".html") && path.basename(file) !== "404.html");
const seen = [];
let metaOk = true;
const metaNotes = [];
for (const file of htmlFiles) {
  const pathname = pagePathFromFile(file);
  const html = fs.readFileSync(file, "utf8");
  const { document } = parseHTML(html);
  const title = document.querySelector("title")?.textContent || "";
  const description = document.querySelector('meta[name="description"]')?.getAttribute("content") || "";
  const canonical = document.querySelector('link[rel="canonical"]')?.getAttribute("href") || "";
  const robots = document.querySelector('meta[name="robots"]')?.getAttribute("content") || "";
  const ogUrl = document.querySelector('meta[property="og:url"]')?.getAttribute("content") || "";
  const expected = absoluteUrl(pathname);
  const jsonText = document.querySelector('script[type="application/ld+json"]')?.textContent || "";
  let jsonUrls = [];
  if (jsonText) {
    const data = JSON.parse(jsonText);
    const nodes = data["@graph"] || [data];
    jsonUrls = nodes.flatMap((node) => [node.url, node.mainEntityOfPage].filter(Boolean));
  }
  const problems = [];
  if (canonical !== expected) problems.push(`canonical ${canonical} != ${expected}`);
  if (ogUrl !== expected) problems.push(`og:url ${ogUrl}`);
  if (jsonUrls.some((url) => url !== expected && !String(url).startsWith(expected.replace(/\/$/, "")) && url !== resolveOrigin())) {
    const foreign = jsonUrls.filter((url) => url !== expected && url !== `${resolveOrigin()}/`);
    if (foreign.length && pathname !== "/") problems.push(`json-ld ${foreign.join(",")}`);
  }
  if (robots !== "noindex, nofollow") problems.push(`robots ${robots}`);
  if (!title || !description) problems.push("missing title or description");
  if (problems.length) {
    metaOk = false;
    metaNotes.push(`${pathname}: ${problems.join("; ")}`);
  }
  seen.push({ pathname, title, description, canonical });
}
const titles = new Set(seen.map((item) => item.title));
const descriptions = new Set(seen.map((item) => item.description));
record(
  "seo.metadata_alignment",
  metaOk && titles.size === seen.length && descriptions.size === seen.length ? "PASS" : "FAIL",
  metaOk ? "Canonical, og:url, robots, and unique titles/descriptions match the staging origin" : metaNotes.join(" | "),
  ["dist"],
);

const home = seen.find((item) => item.pathname === "/");
const articles = seen.find((item) => item.pathname === "/articles/");
const category = seen.find((item) => item.pathname === "/category/app-router/");
const author = seen.find((item) => item.pathname === "/author/editorial-record/");
const article = seen.find((item) => item.pathname === "/articles/nextjs-app-router-cookies-prerender/");
record(
  "reading.routes",
  home && articles && category && author && article ? "PASS" : "FAIL",
  "Index, article list, category, author, and article HTML exist",
  seen.map((item) => item.pathname),
);

const articleHtml = fs.readFileSync(path.join(dist, "articles/nextjs-app-router-cookies-prerender/index.html"), "utf8");
const { document: articleDoc } = parseHTML(articleHtml);
const visibleAuthor = articleDoc.querySelector('[rel="author"]')?.textContent || "";
const times = [...articleDoc.querySelectorAll("time")].map((node) => node.getAttribute("datetime"));
const ld = JSON.parse(articleDoc.querySelector('script[type="application/ld+json"]').textContent);
const posting = ld["@graph"].find((node) => node["@type"] === "BlogPosting");
const authorAgrees = visibleAuthor === posting.author.name && posting.author["@type"] === "Organization";
const datesAgree = times.includes(posting.datePublished) && times.includes(posting.dateModified);
const noFake = !/aggregateRating|jobTitle|alumniOf|"@type":"Person"|reviewRating/i.test(JSON.stringify(ld));
record(
  "seo.author_dates_schema",
  authorAgrees && datesAgree && noFake && posting.headline === articleTitle ? "PASS" : "FAIL",
  `visible author ${visibleAuthor}; dates ${times.join(", ")}`,
  ["dist/articles/nextjs-app-router-cookies-prerender/index.html"],
);

const h1s = [...articleDoc.querySelectorAll("h1")].map((node) => node.textContent);
record(
  "reading.single_h1",
  h1s.length === 1 && h1s[0] === articleTitle ? "PASS" : "FAIL",
  h1s.join(" | "),
  ["artifacts/evidence/snapshots/astro-self-test/article.html", "artifacts/http/article.body.html"],
);

const sitemapFiles = walk(dist).filter((file) => path.basename(file).startsWith("sitemap") && file.endsWith(".xml"));
const sitemapText = sitemapFiles.map((file) => fs.readFileSync(file, "utf8")).join("\n");
const rss = fs.readFileSync(path.join(dist, "rss.xml"), "utf8");
const robots = fs.readFileSync(path.join(dist, "robots.txt"), "utf8");
const articleUrl = absoluteUrl("/articles/nextjs-app-router-cookies-prerender/");
record(
  "seo.sitemap_rss_drafts",
  sitemapText.includes(articleUrl) && rss.includes(articleUrl) && !sitemapText.includes("draft-isolation") && !rss.includes("DRAFT_SENTINEL") && !/^disallow:/im.test(robots)
    ? "PASS"
    : "FAIL",
  "Sitemap and RSS include the published article, exclude draft sentinels, and robots.txt has no Disallow",
  sitemapFiles.map((file) => path.relative(root, file)).concat(["dist/rss.xml", "dist/robots.txt"]),
);

const policy = JSON.parse(fs.readFileSync(path.join(dist, "indexing-policy.json"), "utf8"));
record(
  "staging.noindex",
  policy.reason === "staging" && policy.robots === "noindex, nofollow" && policy.indexable === false ? "PASS" : "FAIL",
  "Staging noindex comes from the indexing policy, not from robots.txt Disallow",
  ["dist/indexing-policy.json"],
);

const experimentRun = path.join(root, "experiments/app-router-rendering/results/runs/20261109T160600Z");
const summary = JSON.parse(fs.readFileSync(path.join(experimentRun, "summary.json"), "utf8"));
const phaseBLog = path.join(experimentRun, "failed/phase-b-blocking-build.log");
const phaseCLog = path.join(experimentRun, "success/phase-c-suspense-build.log");
const phaseBHash = sha256(phaseBLog);
const phaseCHash = sha256(phaseCLog);
const experimentChecks = {
  phaseBExit: summary.phaseB.exitCode,
  phaseCExit: summary.phaseC.exitCode,
  phaseBHashMatches: summary.phaseB.logSha256 === phaseBHash,
  phaseCHashMatches: summary.phaseC.logSha256 === phaseCHash,
  articleQuotesPhaseCHash: articleHtml.includes(phaseCHash),
};
fs.writeFileSync(path.join(evidenceDir, "experiment-hash-check.json"), JSON.stringify({
  reviewClass: "CLOUD_RUN",
  independentRerun: false,
  runId: summary.runId,
  recomputed: { phaseBHash, phaseCHash },
  recorded: { phaseB: summary.phaseB.logSha256, phaseC: summary.phaseC.logSha256 },
  checks: experimentChecks,
}, null, 2));
record(
  "experiment.recorded",
  summary.status === "complete" &&
    experimentChecks.phaseBExit === 1 &&
    experimentChecks.phaseCExit === 0 &&
    experimentChecks.phaseBHashMatches &&
    experimentChecks.phaseCHashMatches &&
    experimentChecks.articleQuotesPhaseCHash
    ? "PASS"
    : "FAIL",
  "Recomputed both phase log SHA-256 values and checked both exit codes against summary.json. This does not rerun the Next.js build.",
  ["artifacts/evidence/experiment-hash-check.json", "experiments/app-router-rendering/results/runs/20261109T160600Z/summary.json"],
);

record(
  "cms.browser_workflow",
  "BLOCKED",
  "Decap has no authenticated Origin backend. local_backend was not enabled. See docs/cms-feasibility.md.",
  ["docs/cms-feasibility.md"],
);
record(
  "cms.review_permissions",
  "BLOCKED",
  "No authenticated editor role exists. The build gate rejects published-without-approval, which is tested separately and is not a browser CMS.",
  ["docs/cms-feasibility.md"],
);
record("production.search_console", "BLOCKED", "Search Console was not used.", []);
record("production.dns", "BLOCKED", "DNS was not changed.", []);
record(
  "responsive.physical_devices",
  "UNTESTED",
  "No physical phone or tablet was used. Narrow results are emulated viewports of the same URL.",
  [],
);
let sameUrlMeasured = null;

const prod = runAstro(["build"], { SITE_MODE: "production", OUT_DIR: path.join(buildRoot, "production-mode") });
const prodPolicy = prod.status === 0
  ? JSON.parse(fs.readFileSync(path.join(buildRoot, "production-mode/indexing-policy.json"), "utf8"))
  : null;
record(
  "production.mode_still_noindex",
  prod.status === 0 && prodPolicy?.reason === "production-unblock-pending" && prodPolicy?.robots === "noindex, nofollow" ? "PASS" : "FAIL",
  "Noindex remains on the production-mode build. Production indexing is not implemented.",
  ["artifacts/builds/production-mode/indexing-policy.json"],
);

const unblock = run("node", ["scripts/production-unblock.mjs"], { EVIDENCE_DIR: evidenceDir });
record(
  "production.unblock_checklist",
  unblock.status === 2 && !String(unblock.stdout || "").includes('"indexable": true') ? "PRODUCTION_NOT_IMPLEMENTED" : "FAIL",
  "Noncore. The unblock program exits 2 and has no source path that removes noindex. This is not a ready production origin.",
  ["artifacts/evidence/production-unblock.json"],
);

const switched = runAstro(["build"], {
  SITE_ORIGIN: "https://fixture-origin.test",
  SITE_MODE: "staging",
  OUT_DIR: path.join(buildRoot, "origin-switch"),
});
let switchOk = false;
if (switched.status === 0) {
  const switchedHtml = fs.readFileSync(
    path.join(buildRoot, "origin-switch/articles/nextjs-app-router-cookies-prerender/index.html"),
    "utf8",
  );
  switchOk =
    switchedHtml.includes("https://fixture-origin.test/articles/nextjs-app-router-cookies-prerender/") &&
    !switchedHtml.includes("https://www.fixture-origin.test") &&
    switchedHtml.includes("noindex, nofollow");
}
record(
  "seo.origin_switch",
  switchOk ? "PASS" : "FAIL",
  "Fixture origin changes canonical host and does not add www. It is not the production domain, and noindex stays.",
  ["artifacts/builds/origin-switch"],
);

const fixture = runAstro(["build"], {
  ARTICLE_CONTENT_DIR: path.join(root, "tests/fixtures/pagination"),
  PAGE_SIZE: "1",
  OUT_DIR: path.join(buildRoot, "pagination-fixture"),
});
let page2Ok = false;
if (fixture.status === 0) {
  const page2 = fs.readFileSync(path.join(buildRoot, "pagination-fixture/articles/page/2/index.html"), "utf8");
  const { document: page2Doc } = parseHTML(page2);
  const canonical = page2Doc.querySelector('link[rel="canonical"]')?.getAttribute("href");
  const title = page2Doc.querySelector("title")?.textContent || "";
  page2Ok = canonical === `${TEMPORARY_ORIGIN}/articles/page/2/` && title.includes("page 2") && canonical !== `${TEMPORARY_ORIGIN}/`;
}
record(
  "seo.pagination_canonical",
  page2Ok ? "PASS" : "FAIL",
  "Fixture page 2 canonical is itself, not the homepage. The shipped corpus has one technical article, so its page 2 is a real 404.",
  ["artifacts/builds/pagination-fixture/articles/page/2/index.html"],
);

const tokenPath = path.join(os.homedir(), ".local", "share", "provisional-field-notes", "preview.token");
const preview = spawn("node", ["scripts/preview-server.mjs"], {
  cwd: root,
  env: { ...process.env, PREVIEW_ROOT: dist, PREVIEW_PORT: "8741" },
  stdio: ["ignore", "pipe", "pipe"],
});
let previewLog = "";
preview.stdout.on("data", (chunk) => {
  previewLog += chunk;
});
preview.stderr.on("data", (chunk) => {
  previewLog += chunk;
});
await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error("preview did not listen")), 10000);
  const wait = () => {
    if (previewLog.includes("preview listening")) {
      clearTimeout(timer);
      resolve();
    } else setTimeout(wait, 50);
  };
  wait();
});
const token = fs.readFileSync(tokenPath, "utf8").trim();

async function request(urlPath, { auth = false } = {}) {
  const headers = auth ? { Authorization: `Bearer ${token}` } : {};
  const response = await fetch(`http://127.0.0.1:8741${urlPath}`, { headers, redirect: "manual" });
  const buf = Buffer.from(await response.arrayBuffer());
  const headerText = [`HTTP/1.1 ${response.status} ${response.statusText}`, ...[...response.headers].map(([key, value]) => `${key}: ${value}`)].join("\n");
  return { status: response.status, headerText, body: buf.toString("utf8"), bytes: buf };
}

const unauth = await request("/articles/nextjs-app-router-cookies-prerender/");
fs.writeFileSync(path.join(httpDir, "unauthorized.headers"), unauth.headerText);
fs.writeFileSync(path.join(httpDir, "unauthorized.body.html"), unauth.body);
record(
  "preview.unauthorized",
  unauth.status === 401 && !unauth.body.includes(articleTitle) && !unauth.body.includes("DRAFT_SENTINEL") && !unauth.body.includes("Provisional Field Notes")
    ? "PASS"
    : "FAIL",
  "Unauthorized HTTP does not return publication content. The token is not recorded.",
  ["artifacts/http/unauthorized.headers", "artifacts/http/unauthorized.body.html"],
);

const authArticle = await request("/articles/nextjs-app-router-cookies-prerender/", { auth: true });
fs.writeFileSync(path.join(httpDir, "article.headers"), authArticle.headerText);
fs.writeFileSync(path.join(httpDir, "article.body.html"), authArticle.body);
record(
  "preview.authorized_raw_http",
  authArticle.status === 200 && authArticle.body.includes(articleTitle) && authArticle.headerText.toLowerCase().includes("x-robots-tag: noindex")
    ? "PASS"
    : "FAIL",
  "Authorized curl-equivalent response is the raw HTML document, including noindex.",
  ["artifacts/http/article.headers", "artifacts/http/article.body.html"],
);

const missing = await request("/not-a-real-page/", { auth: true });
fs.writeFileSync(path.join(httpDir, "missing.headers"), missing.headerText);
fs.writeFileSync(path.join(httpDir, "missing.body.html"), missing.body);
record(
  "preview.http_404",
  missing.status === 404 && missing.body.includes("Page not found") ? "PASS" : "FAIL",
  "Unknown URLs return HTTP 404, not a soft 200.",
  ["artifacts/http/missing.headers"],
);

const pagesToSave = ["/", "/articles/", "/category/app-router/", "/author/editorial-record/", "/rss.xml", "/robots.txt"];
const crawlNotes = [];
const crawlEvidence = [];
for (const urlPath of pagesToSave) {
  const result = await request(urlPath, { auth: true });
  const name = urlPath === "/" ? "home" : urlPath.replaceAll("/", "_").replace(/^_/, "").replace(/_$/, "");
  fs.writeFileSync(path.join(httpDir, `${name}.headers`), result.headerText);
  fs.writeFileSync(path.join(httpDir, `${name}.body`), result.body);
  crawlEvidence.push(`artifacts/http/${name}.headers`, `artifacts/http/${name}.body`);
  if (result.status !== 200 || result.bytes < 20) crawlNotes.push(`${urlPath} status ${result.status} bytes ${result.bytes}`);
  const headerPath = result.headerText.split("\n")[0] || "";
  if (!headerPath.includes(String(result.status))) crawlNotes.push(`${urlPath} status line mismatch`);
}
record(
  "seo.crawl_saved",
  crawlNotes.length === 0 ? "PASS" : "FAIL",
  crawlNotes.length === 0 ? "Each saved response was HTTP 200 and non-empty." : crawlNotes.join("; "),
  crawlEvidence,
);

const assetHrefs = [...parseHTML(authArticle.body).document.querySelectorAll("link[href], script[src], img[src]")]
  .map((node) => node.getAttribute("href") || node.getAttribute("src"))
  .filter((value) => value && value.startsWith("/"));
let assetsOk = assetHrefs.length > 0;
for (const href of assetHrefs) {
  const result = await request(href, { auth: true });
  if (result.status !== 200) assetsOk = false;
}
record("seo.internal_assets", assetsOk ? "PASS" : "FAIL", `Checked ${assetHrefs.length} same-origin assets from the article.`, assetHrefs);

const adMarkup = {
  adSlotElements: (authArticle.body.match(/class="ad-slot"/g) || []).length,
  adsTxt: fs.existsSync(path.join(dist, "ads.txt")),
  scriptSrc: [...parseHTML(authArticle.body).document.querySelectorAll("script[src]")].map((node) => node.getAttribute("src")),
};
adMarkup.externalScriptSrc = adMarkup.scriptSrc.filter((src) => /^https?:\/\//i.test(src || ""));
fs.writeFileSync(path.join(evidenceDir, "ads-markup.json"), JSON.stringify(adMarkup, null, 2));
record(
  "ads.off_by_default",
  adMarkup.adSlotElements === 0 && !adMarkup.adsTxt && adMarkup.externalScriptSrc.length === 0 ? "PASS" : "FAIL",
  "Default HTML has no ad slot, no ads.txt, and no absolute external script src. A name search alone is not the check. Network capture is a separate criterion.",
  ["artifacts/evidence/ads-markup.json", "artifacts/http/article.body.html"],
);

const releaseA = run("node", ["scripts/publish-release.mjs", "--from-dir", dist]);
const pointerA = JSON.parse(fs.readFileSync(path.join(root, "artifacts/releases/current.json"), "utf8"));
const sentenceFile = path.join(root, pointerA.site, "articles/nextjs-app-router-cookies-prerender/index.html");
const sentenceBefore = fs.readFileSync(sentenceFile, "utf8");
const checksumBefore = sha256(sentenceFile);
const badCopy = path.join(root, "src/content/articles/unapproved-published.md");
fs.copyFileSync(path.join(root, "tests/fixtures/unapproved-published.md"), badCopy);
const failedBuild = runAstro(["build"], { OUT_DIR: path.join(os.tmpdir(), `pfn-fail-${Date.now()}`) });
fs.rmSync(badCopy, { force: true });
const checksumAfterFail = sha256(sentenceFile);
record(
  "release.failed_build_keeps_last_good",
  releaseA.status === 0 && failedBuild.status !== 0 && checksumBefore === checksumAfterFail ? "PASS" : "FAIL",
  "An unapproved published article fails the build and does not replace the current release file.",
  ["artifacts/releases/current.json"],
);

const tamperedDir = fs.mkdtempSync(path.join(os.tmpdir(), "pfn-tamper-"));
fs.cpSync(dist, tamperedDir, { recursive: true });
const tamperedArticle = path.join(tamperedDir, "articles/nextjs-app-router-cookies-prerender/index.html");
fs.writeFileSync(
  tamperedArticle,
  fs
    .readFileSync(tamperedArticle, "utf8")
    .replace("This run did not use a production host.", "TAMPERED_SENTENCE_B")
    .replace('href="/category/app-router/"', 'href="/category/tampered/"'),
);
const releaseB = run("node", ["scripts/publish-release.mjs", "--from-dir", tamperedDir]);
const pointerB = JSON.parse(fs.readFileSync(path.join(root, "artifacts/releases/current.json"), "utf8"));
const simulate = run("node", ["scripts/publish-release.mjs", "--from-dir", tamperedDir], { SIMULATE_BUILD_FAILURE: "1" });
const pointerAfterSimulate = JSON.parse(fs.readFileSync(path.join(root, "artifacts/releases/current.json"), "utf8"));
const restore = run("node", ["scripts/restore-release.mjs", pointerA.id]);
const restoredHtml = fs.readFileSync(path.join(root, "artifacts/releases/items", pointerA.id, "site/articles/nextjs-app-router-cookies-prerender/index.html"), "utf8");
record(
  "release.rollback_content_and_links",
  releaseB.status === 0 &&
    simulate.status !== 0 &&
    pointerAfterSimulate.id === pointerB.id &&
    restore.status === 0 &&
    restoredHtml.includes("This run did not use a production host.") &&
    restoredHtml.includes('href="/category/app-router/"') &&
    !restoredHtml.includes("TAMPERED_SENTENCE_B") &&
    sha256(path.join(root, "artifacts/releases/items", pointerA.id, "site/articles/nextjs-app-router-cookies-prerender/index.html")) === checksumBefore
    ? "PASS"
    : "FAIL",
  "Restore brings back the original sentence and category link and matches the earlier checksum.",
  ["artifacts/releases/current.json"],
);

record(
  "editorial.build_gate_unapproved",
  failedBuild.status !== 0 ? "PASS" : "FAIL",
  "The schema rejects status published with review pending. This is a build gate, not a browser permission system.",
  ["artifacts/evidence/build.log"],
);

const viewportRecords = [];
try {
  const { chromium } = await import("playwright");
  const browser = await chromium.launch({ headless: true });
  const browserVersion = browser.version();
  const viewports = [
    { name: "320", width: 320, height: 720 },
    { name: "390", width: 390, height: 844 },
    { name: "768", width: 768, height: 1024 },
    { name: "desktop", width: 1280, height: 800 },
  ];
  const targets = [
    { name: "article", path: "/articles/nextjs-app-router-cookies-prerender/" },
    { name: "home", path: "/" },
    { name: "category", path: "/category/app-router/" },
    { name: "author", path: "/author/editorial-record/" },
  ];
  let overflowOk = true;
  let sameUrlOk = true;
  const requestLog = [];
  for (const viewport of viewports) {
    for (const target of targets) {
      if (target.name !== "article" && viewport.name !== "desktop" && viewport.name !== "320") continue;
      const context = await browser.newContext({
        viewport: { width: viewport.width, height: viewport.height },
        javaScriptEnabled: false,
        isMobile: false,
        deviceScaleFactor: 1,
        hasTouch: false,
      });
      await context.addCookies([
        { name: "preview_session", value: token, domain: "127.0.0.1", path: "/", httpOnly: true, secure: false },
      ]);
      const page = await context.newPage();
      const response = await page.goto(`http://127.0.0.1:8741${target.path}`, { waitUntil: "load" });
      const url = new URL(page.url());
      if (url.pathname.replace(/\/$/, "") !== target.path.replace(/\/$/, "") || url.hostname !== "127.0.0.1") sameUrlOk = false;
      if (url.hostname.startsWith("m.") || url.pathname.includes("/mobile")) sameUrlOk = false;
      const metrics = await page.evaluate(() => {
        const box = (selector) => {
          const el = document.querySelector(selector);
          if (!el) return null;
          const rect = el.getBoundingClientRect();
          return {
            scrollWidth: el.scrollWidth,
            clientWidth: el.clientWidth,
            right: rect.right,
            position: getComputedStyle(el).position,
          };
        };
        return {
          doc: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          nav: box(".primary-nav"),
          pre: box("pre"),
          table: box(".table-scroll"),
          ad: box(".ad-slot"),
        };
      });
      const docOverflow = metrics.doc > 1;
      if (docOverflow) overflowOk = false;
      if (metrics.nav && metrics.nav.right > viewport.width + 1) overflowOk = false;
      if (metrics.pre && metrics.pre.right > viewport.width + 1) overflowOk = false;
      if (metrics.table && metrics.table.right > viewport.width + 1) overflowOk = false;
      if (metrics.ad && metrics.ad.position !== "static") overflowOk = false;
      const shotName = `${target.name}-${viewport.name}-js-disabled.png`;
      await page.screenshot({ path: path.join(shotDir, shotName), fullPage: true });
      viewportRecords.push({
        file: `artifacts/screenshots/${shotName}`,
        url: target.path,
        browser: `Chromium ${browserVersion}`,
        viewport: { width: viewport.width, height: viewport.height },
        method: "Playwright Chromium viewport emulation, javaScriptEnabled false, isMobile false, deviceScaleFactor 1, hasTouch false",
        physicalDevice: false,
        httpStatus: response?.status() ?? null,
        documentOverflowPx: metrics.doc,
        localScroll: {
          nav: metrics.nav,
          pre: metrics.pre,
          table: metrics.table,
        },
      });
      await context.close();
    }
  }
  const narrowArticle = viewportRecords.find((item) => item.file.includes("article-320"));
  const navFits =
    narrowArticle &&
    narrowArticle.localScroll.nav &&
    narrowArticle.localScroll.nav.scrollWidth <= narrowArticle.localScroll.nav.clientWidth + 1;
  const localScroll =
    navFits &&
    narrowArticle.localScroll.pre &&
    narrowArticle.localScroll.pre.scrollWidth > narrowArticle.localScroll.pre.clientWidth &&
    narrowArticle.localScroll.table &&
    narrowArticle.localScroll.table.scrollWidth > narrowArticle.localScroll.table.clientWidth;
  sameUrlMeasured = sameUrlOk;
  record(
    "responsive.emulated_viewports",
    overflowOk && sameUrlOk && localScroll ? "PASS" : "FAIL",
    "Emulated 320, 390, 768, and 1280 on the same paths. Navigation fits. Code and tables scroll locally. This is not a physical device.",
    viewportRecords.map((item) => item.file),
  );

  // Three-track layout. Ads are off in this build, so the railed grid must
  // not exist: the article page must fall back to one centred column with no
  // rail tracks and no reserved ad box.
  const railContext = await browser.newContext({ viewport: { width: 1440, height: 900 }, javaScriptEnabled: false });
  await railContext.addCookies([
    { name: "preview_session", value: token, domain: "127.0.0.1", path: "/", httpOnly: true, secure: false },
  ]);
  const railPage = await railContext.newPage();
  const railResponse = await railPage.goto("http://127.0.0.1:8741/articles/nextjs-app-router-cookies-prerender/", {
    waitUntil: "domcontentloaded",
  });
  const railMetrics = await railPage.evaluate(() => {
    const frame = document.querySelector(".page-frame");
    const cs = frame ? getComputedStyle(frame) : null;
    return {
      hasRailedClass: !!frame && frame.classList.contains("page-frame--railed"),
      display: cs ? cs.display : null,
      gridTemplateColumns: cs ? cs.gridTemplateColumns : null,
      railElements: document.querySelectorAll(".rail").length,
      adSlots: document.querySelectorAll(".ad-slot").length,
      mainWidth: Math.round(document.querySelector("#main")?.getBoundingClientRect().width ?? 0),
      centered: (() => {
        const mainEl = document.querySelector("#main");
        const headerEl = document.querySelector(".site-header");
        if (!mainEl || !headerEl) return false;
        const mainRect = mainEl.getBoundingClientRect();
        const headerRect = headerEl.getBoundingClientRect();
        const leftGap = mainRect.left;
        const rightGap = window.innerWidth - mainRect.right;
        return Math.abs(leftGap - rightGap) <= 2 && Math.abs(headerRect.left - mainRect.left) <= 2 && Math.abs(headerRect.width - mainRect.width) <= 2;
      })(),
    };
  });
  await railContext.close();
  fs.writeFileSync(path.join(evidenceDir, "layout-rails.json"), JSON.stringify(railMetrics, null, 2));
  const railsCollapsed =
    railResponse?.status() === 200 &&
    !railMetrics.hasRailedClass &&
    railMetrics.railElements === 0 &&
    railMetrics.adSlots === 0 &&
    railMetrics.mainWidth > 0 &&
    railMetrics.centered;
  record(
    "layout.rails_collapse_without_ads",
    railsCollapsed ? "PASS" : "FAIL",
    `Ads are off in this build. The article page must render one centred column with no rail elements and no ad slot. HTTP ${railResponse?.status() ?? "none"}, main width ${railMetrics.mainWidth}px, rail elements ${railMetrics.railElements}, ad slots ${railMetrics.adSlots}.`,
    ["artifacts/evidence/layout-rails.json"],
  );

  const jsContext = await browser.newContext({ viewport: { width: 1280, height: 800 }, javaScriptEnabled: true, isMobile: false });
  await jsContext.addCookies([
    { name: "preview_session", value: token, domain: "127.0.0.1", path: "/", httpOnly: true, secure: false },
  ]);
  const jsPage = await jsContext.newPage();
  jsPage.on("request", (req) => requestLog.push(req.url()));
  await jsPage.goto("http://127.0.0.1:8741/articles/nextjs-app-router-cookies-prerender/", { waitUntil: "networkidle" });
  await jsPage.keyboard.press("Tab");
  const skipFocused = await jsPage.evaluate(() => document.activeElement?.classList.contains("skip-link"));
  await jsPage.keyboard.press("Enter");
  const mainFocused = await jsPage.evaluate(() => document.activeElement?.id === "main");
  await jsPage.screenshot({ path: path.join(shotDir, "keyboard-focus.png") });
  const storage = await jsPage.evaluate(() => ({
    local: Object.keys(localStorage),
    session: Object.keys(sessionStorage),
    optionalScripts: document.querySelectorAll("script[data-optional]").length,
  }));
  const consentButtons = await jsPage.locator("[data-consent]").count();
  let rejected = null;
  let granted = { value: null, optionalScripts: 0 };
  let revoked = null;
  if (consentButtons > 0) {
    await jsPage.click("[data-consent='reject']");
    rejected = await jsPage.evaluate(() => localStorage.getItem("consent.v1"));
    await jsPage.click("[data-consent='grant']");
    granted = await jsPage.evaluate(() => ({
      value: localStorage.getItem("consent.v1"),
      optionalScripts: document.querySelectorAll("script[data-optional]").length,
    }));
    await jsPage.click("[data-consent='revoke']");
    revoked = await jsPage.evaluate(() => localStorage.getItem("consent.v1"));
  }
  const consentQuiet = consentButtons === 0;
  const consentExercised = rejected === "rejected" && granted.value === "granted" && granted.optionalScripts === 0 && revoked === "rejected";
  const thirdParty = requestLog.filter((url) => {
    try {
      return new URL(url).hostname !== "127.0.0.1";
    } catch {
      return true;
    }
  });
  record("reading.keyboard", skipFocused && mainFocused ? "PASS" : "FAIL", "Tab reaches the skip link and Enter moves to main.", ["artifacts/screenshots/keyboard-focus.png"]);
  record(
    "privacy.no_tracking_default",
    storage.local.length === 0 && storage.optionalScripts === 0 && thirdParty.length === 0 && (consentQuiet || consentExercised)
      ? "PASS"
      : "FAIL",
    consentQuiet
      ? `storage ${storage.local.join(",") || "empty"}; third-party requests ${thirdParty.length}; consent controls hidden because no optional script is configured`
      : `storage before click ${storage.local.join(",") || "empty"}; third-party requests ${thirdParty.length}; consent reject/grant/revoke exercised`,
    ["artifacts/evidence/privacy-check.json"],
  );
  fs.writeFileSync(
    path.join(evidenceDir, "privacy-check.json"),
    JSON.stringify({ storageBeforeClick: storage, rejected, granted, revoked, thirdParty, requestHosts: [...new Set(requestLog.map((url) => { try { return new URL(url).host; } catch { return "unparsed"; } }))] }, null, 2),
  );

  const perfRuns = [];
  for (let index = 0; index < 3; index += 1) {
    const context = await browser.newContext({ viewport: { width: 1366, height: 768 }, javaScriptEnabled: true, isMobile: false });
    await context.addCookies([
      { name: "preview_session", value: token, domain: "127.0.0.1", path: "/", httpOnly: true, secure: false },
    ]);
    const page = await context.newPage();
    const client = await context.newCDPSession(page);
    await client.send("Network.setCacheDisabled", { cacheDisabled: true });
    await page.goto("http://127.0.0.1:8741/articles/nextjs-app-router-cookies-prerender/", { waitUntil: "load" });
    await page.waitForTimeout(400);
    const metrics = await page.evaluate(
      () =>
        new Promise((resolve) => {
          let lcp = 0;
          let cls = 0;
          try {
            new PerformanceObserver((list) => {
              const entries = list.getEntries();
              if (entries.length) lcp = entries[entries.length - 1].startTime;
            }).observe({ type: "largest-contentful-paint", buffered: true });
            new PerformanceObserver((list) => {
              for (const entry of list.getEntries()) if (!entry.hadRecentInput) cls += entry.value;
            }).observe({ type: "layout-shift", buffered: true });
          } catch {
            resolve({ lcp: null, cls: null, error: "observer-unavailable" });
            return;
          }
          setTimeout(() => resolve({ lcp, cls }), 200);
        }),
    );
    perfRuns.push({ run: index + 1, ...metrics });
    await context.close();
  }
  fs.writeFileSync(
    path.join(evidenceDir, "lab-performance.json"),
    JSON.stringify(
      {
        label: "lab proxy only, not field Core Web Vitals and not INP",
        conditions: {
          url: "http://127.0.0.1:8741/articles/nextjs-app-router-cookies-prerender/",
          browser: `Chromium ${browserVersion}`,
          viewport: { width: 1366, height: 768 },
          cache: "cold; Network.setCacheDisabled true; new context each run",
          cpuThrottling: "none",
          networkThrottling: "none",
          runs: 3,
          physicalDevice: false,
          method: "PerformanceObserver in Playwright, buffered LCP and CLS",
        },
        runs: perfRuns,
      },
      null,
      2,
    ),
  );
  record(
    "performance.lab_lcp_cls",
    "MEASUREMENT_ONLY",
    `Not an acceptance threshold. Observation after load is about 0.6s, with no CPU or network throttle, so the numbers are not a field or lab-threshold result. Values: ${perfRuns.map((item) => `run ${item.run} LCP ${item.lcp} CLS ${item.cls}`).join("; ")}`,
    ["artifacts/evidence/lab-performance.json"],
  );
  await browser.close();
} catch (error) {
  record("responsive.emulated_viewports", "FAIL", `Browser checks did not finish: ${error.message}`, []);
}

fs.mkdirSync(path.join(evidenceDir, "releases"), { recursive: true });
for (const id of [pointerA.id, pointerB.id]) {
  fs.copyFileSync(
    path.join(root, "artifacts/releases/items", id, "SHA256SUMS"),
    path.join(evidenceDir, "releases", `${id}.SHA256SUMS`),
  );
}
fs.writeFileSync(
  path.join(evidenceDir, "rollback.json"),
  JSON.stringify(
    {
      releaseA: pointerA.id,
      releaseB: pointerB.id,
      restoredTo: pointerA.id,
      articleChecksum: checksumBefore,
      sentence: "This run did not use a production host.",
      link: "/category/app-router/",
    },
    null,
    2,
  ),
);
fs.writeFileSync(path.join(evidenceDir, "viewport-records.json"), JSON.stringify(viewportRecords, null, 2));
preview.kill("SIGTERM");
fs.writeFileSync(path.join(evidenceDir, "preview.log"), previewLog.replaceAll(token, "[redacted]"));

record(
  "responsive.same_url",
  sameUrlMeasured === true ? "PASS" : sameUrlMeasured === false ? "FAIL" : "UNVERIFIED",
  sameUrlMeasured === null
    ? "No browser run measured the address bar. A fixed PASS is not recorded."
    : "Each emulated viewport kept the requested path on 127.0.0.1, with no m. host and no /mobile path.",
  ["artifacts/evidence/viewport-records.json"],
);

function writeManifest() {
  const sourceArchive = run("git", ["archive", "--format=tar", "HEAD"]);
  const sourceTreeSha256 = crypto.createHash("sha256").update(sourceArchive.stdout || Buffer.alloc(0)).digest("hex");
  const distDir = path.join(root, "dist");
  const buildHash = crypto.createHash("sha256");
  if (fs.existsSync(distDir)) {
    for (const file of walk(distDir).sort()) {
      buildHash.update(path.relative(distDir, file).split(path.sep).join("/"));
      buildHash.update(fs.readFileSync(file));
    }
  }
  const hashes = {
    gitHead: head,
    sourceTreeCommand: "git archive --format=tar HEAD | sha256sum",
    sourceTreeSha256,
    buildTreeSha256: buildHash.digest("hex"),
    note: "Build hash covers dist/ for this run. dist/ is not committed. HEAD does not include uncommitted edits made after the last commit.",
  };
  fs.writeFileSync(path.join(evidenceDir, "hashes.json"), JSON.stringify(hashes, null, 2));
  const failed = criteria.filter((item) => item.status === "FAIL");
  const coreBlocked = criteria.filter((item) =>
    ["cms.browser_workflow", "cms.review_permissions"].includes(item.id) && item.status === "BLOCKED",
  );
  const mandatoryOpen = criteria.filter((item) =>
    ["responsive.physical_devices", "responsive.same_url"].includes(item.id) &&
    ["UNTESTED", "UNVERIFIED", "BLOCKED"].includes(item.status),
  );
  const production = criteria.find((item) => item.id === "production.unblock_checklist");
  let overall = "NOT_ACCEPTED";
  let exitCode = 2;
  if (failed.length) {
    overall = "NOT_ACCEPTED";
    exitCode = 1;
  } else if (coreBlocked.length || mandatoryOpen.length) {
    overall = "NOT_ACCEPTED";
    exitCode = 2;
  } else {
    overall = "ACCEPTED_WITH_NONCORE_PRODUCTION_NOT_IMPLEMENTED";
    exitCode = 0;
  }
  const manifest = {
    generatedAt: new Date().toISOString(),
    runId: acceptanceRunId,
    reviewClass: "CLOUD_RUN",
    staticReviewOf: "31935edb2299494a7b5324db006b77ce1187af59",
    staticReviewDoesNotCover: "c564d500d817233d0ee2d4e769fe5d86b814b435",
    independentSpecialistReviewOfThisRun: "PENDING",
    physicalDevices: "PHYSICAL_UNTESTED",
    gitHeadAtRun: head,
    hashes,
    node: process.version,
    astro: astroVersion,
    temporaryOrigin: TEMPORARY_ORIGIN,
    productionOrigin: "PRODUCTION_NOT_IMPLEMENTED",
    overall,
    exitCode,
    noncoreProduction: production?.status || "PRODUCTION_NOT_IMPLEMENTED",
    commands: [
      "npm run typecheck",
      "npm run build",
      "node scripts/preview-server.mjs",
      "node scripts/acceptance.mjs",
      "npm run unblock",
    ],
    criteria,
  };
  fs.writeFileSync(path.join(evidenceDir, "gate-output.json"), JSON.stringify(manifest, null, 2));
  return exitCode;
}
const exitCode = writeManifest();
process.exit(exitCode);
