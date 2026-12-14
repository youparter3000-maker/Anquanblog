import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { parseHTML } from "linkedom";

const root = "/workspace";
const snap = path.join(root, "artifacts/evidence/snapshots/astro-self-test");
fs.mkdirSync(snap, { recursive: true });
const copies = [
  ["dist/articles/nextjs-app-router-cookies-prerender/index.html", "article.html"],
  ["dist/404.html", "404.html"],
  ["dist/indexing-policy.json", "indexing-policy.json"],
  ["dist/robots.txt", "robots.txt"],
  ["dist/rss.xml", "rss.xml"],
  ["dist/sitemap-0.xml", "sitemap-0.xml"],
  ["dist/sitemap-index.xml", "sitemap-index.xml"],
  ["artifacts/releases/current.json", "release-current.json"],
];
const sums = [];
for (const [from, to] of copies) {
  const src = path.join(root, from);
  const dest = path.join(snap, to);
  fs.copyFileSync(src, dest);
  const hash = createHash("sha256").update(fs.readFileSync(dest)).digest("hex");
  sums.push(`${hash}  ${to}`);
}
fs.writeFileSync(path.join(snap, "SHA256SUMS"), sums.join("\n") + "\n");

const runDir = path.join(root, "experiments/app-router-rendering/results/runs/20261109T160600Z");
const summary = JSON.parse(fs.readFileSync(path.join(runDir, "summary.json"), "utf8"));
const phaseB = fs.readFileSync(path.join(runDir, "failed/phase-b-blocking-build.log"));
const phaseC = fs.readFileSync(path.join(runDir, "success/phase-c-suspense-build.log"));
const phaseBHash = createHash("sha256").update(phaseB).digest("hex");
const phaseCHash = createHash("sha256").update(phaseC).digest("hex");
const article = fs.readFileSync(path.join(snap, "article.html"), "utf8");
fs.writeFileSync(
  path.join(root, "artifacts/evidence/experiment-hash-check.json"),
  JSON.stringify(
    {
      reviewClass: "CLOUD_RUN",
      independentRerun: false,
      qaCorroboration: "Read-only recomputation. The Next.js build was not run again.",
      runId: summary.runId,
      phaseBExit: summary.phaseB.exitCode,
      phaseCExit: summary.phaseC.exitCode,
      recordedPhaseB: summary.phaseB.logSha256,
      recordedPhaseC: summary.phaseC.logSha256,
      recomputedPhaseB: phaseBHash,
      recomputedPhaseC: phaseCHash,
      phaseBMatches: summary.phaseB.logSha256 === phaseBHash,
      phaseCMatches: summary.phaseC.logSha256 === phaseCHash,
      articleQuotesPhaseCHash: article.includes(phaseCHash),
      articleQuotesPhaseBHash: article.includes(summary.phaseB.logSha256),
    },
    null,
    2,
  ),
);

const { document } = parseHTML(article);
const h1 = [...document.querySelectorAll("h1")].map((node) => node.textContent);
const scripts = [...document.querySelectorAll("script[src]")].map((node) => node.getAttribute("src"));
fs.writeFileSync(
  path.join(root, "artifacts/evidence/reading-single-h1.json"),
  JSON.stringify({ h1, count: h1.length, source: "artifacts/evidence/snapshots/astro-self-test/article.html" }, null, 2),
);
fs.writeFileSync(
  path.join(root, "artifacts/evidence/ads-markup.json"),
  JSON.stringify(
    {
      adSlotElements: (article.match(/class="ad-slot"/g) || []).length,
      externalScriptSrc: scripts.filter((src) => /^https?:\/\//i.test(src || "")),
      scriptSrc: scripts,
      note: "Markup of the saved article HTML. This is not a network capture. The historical privacy request list was not archived.",
    },
    null,
    2,
  ),
);

const archive = spawnSync("git", ["archive", "--format=tar", "31935edb2299494a7b5324db006b77ce1187af59"], { cwd: root });
const sourceHash = createHash("sha256").update(archive.stdout).digest("hex");
const manifestHash = createHash("sha256").update(fs.readFileSync(path.join(root, "artifacts/evidence/manifest.json"))).digest("hex");
fs.writeFileSync(
  path.join(root, "artifacts/evidence/lineage.json"),
  JSON.stringify(
    {
      immutableSelfTestManifest: "artifacts/evidence/manifest.json",
      immutableSelfTestManifestSha256: manifestHash,
      gitHeadAtRunRecordedBySelfTest: "87e61843d3408f70455efaf08adc888541064401",
      gitHeadAtRunMeaning: "Parent commit at the time the self-test process started. It is the repository initialization commit, not the commit that contains the evidence.",
      evidenceCommitContainingSelfTest: "31935edb2299494a7b5324db006b77ce1187af59",
      sourceTreeSha256OfEvidenceCommit: sourceHash,
      sourceTreeCommand: "git archive --format=tar 31935edb2299494a7b5324db006b77ce1187af59 | sha256sum",
      snapshotSha256File: "artifacts/evidence/snapshots/astro-self-test/SHA256SUMS",
      fullDistNotCommitted: true,
      releasePointerNotInSelfTestCommit: true,
      sanitizedReleasePointer: "artifacts/evidence/snapshots/astro-self-test/release-current.json",
      committedReleaseChecksums: [
        "artifacts/evidence/releases/2026-11-09T162350115Z-c277d2.SHA256SUMS",
        "artifacts/evidence/releases/2026-11-09T162351501Z-a402bd.SHA256SUMS",
      ],
    },
    null,
    2,
  ),
);
console.log(JSON.stringify({ sourceHash, manifestHash, h1, phaseBMatches: summary.phaseB.logSha256 === phaseBHash, phaseCMatches: summary.phaseC.logSha256 === phaseCHash }));
