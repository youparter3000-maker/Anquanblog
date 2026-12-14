import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = "/workspace";
const startedAt = new Date().toISOString();
const outDir = path.join(root, "artifacts/wordpress/runs/wp-verdict");
fs.mkdirSync(outDir, { recursive: true });

function readJson(relative) {
  return JSON.parse(fs.readFileSync(path.join(root, relative), "utf8"));
}
function sha256(relative) {
  return createHash("sha256").update(fs.readFileSync(path.join(root, relative))).digest("hex");
}

const browser = readJson("artifacts/wordpress/runs/browser-20261109T1740/browser-lifecycle.json");
const media = readJson("artifacts/wordpress/media-isolation.json");
const workflow = readJson("artifacts/wordpress/workflow.json");
const restore = readJson("artifacts/wordpress/runs/restore-roundtrip/report.json");
const browserSteps = Object.fromEntries(browser.steps.map((step) => [step.id, step.status]));
const workflowChecks = Object.fromEntries(workflow.checks.map((check) => [check.id, check.status]));

const reasons = [];
if (media.status !== "FAIL" || media.cases.anonymous.status !== 200) {
  reasons.push("media evidence is missing or no longer shows anonymous HTTP 200");
} else {
  reasons.push("anonymous direct read of unpublished media returned HTTP 200");
}
reasons.push("remote protected preview is NOT_DELIVERED");

const verdict = {
  scope: "current WordPress fixture only",
  notTheDecapGate: "artifacts/evidence/manifest.json remains the immutable Decap-era self-test. Its cms.* BLOCKED rows are not the reason for this verdict.",
  physicalDevices: "PHYSICAL_UNTESTED",
  physicalDevicesDoNotDecideThisVerdict: true,
  startedAt,
  browserRun: {
    file: "artifacts/wordpress/runs/browser-20261109T1740/browser-lifecycle.json",
    sha256: sha256("artifacts/wordpress/runs/browser-20261109T1740/browser-lifecycle.json"),
    steps: browserSteps,
  },
  unauthorizedDraft: {
    file: "artifacts/wordpress/workflow.json",
    anonymousCannotReadDraft: workflowChecks.anonymous_cannot_read_draft,
    contributorCannotPublish: workflowChecks.contributor_cannot_publish,
  },
  media: {
    file: "artifacts/wordpress/media-isolation.json",
    sha256: sha256("artifacts/wordpress/media-isolation.json"),
    anonymousStatus: media.cases.anonymous.status,
    status: "FAIL",
  },
  restore: {
    file: "artifacts/wordpress/runs/restore-roundtrip/report.json",
    sha256: sha256("artifacts/wordpress/runs/restore-roundtrip/report.json"),
    status: restore.status,
  },
  remoteProtectedPreview: "NOT_DELIVERED",
  independentReviewOfThisVerdict: "PENDING",
  staticReviewCompletedFor: ["568691a83edf756643d3a11c7ccfb0363f5babb8", "38503a8347f8f30d21eacfcb1c9c46b9e84fc99e"],
  earlierStaticReviewAlsoCompletedFor: ["31935edb2299494a7b5324db006b77ce1187af59"],
  overall: "NOT_ACCEPTED",
  failureReasons: reasons,
};
const head = spawnSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).stdout.trim();
verdict.gitHeadAtRun = head;
verdict.finishedAt = new Date().toISOString();
fs.writeFileSync(path.join(outDir, "verdict.json"), JSON.stringify(verdict, null, 2));
const text = JSON.stringify({ overall: verdict.overall, reasons, restore: restore.status, media: media.cases.anonymous.status }, null, 2);
fs.writeFileSync(path.join(outDir, "stdout.txt"), text + "\nEXIT:2\n");
console.log(text);
process.exit(2);
