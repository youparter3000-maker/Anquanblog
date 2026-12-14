import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const root = process.cwd();
const id = process.argv[2];
if (!id) {
  console.error("Usage: node scripts/restore-release.mjs <id>");
  process.exit(1);
}
const item = path.join(root, "artifacts", "releases", "items", id);
const site = path.join(item, "site");
const sumsPath = path.join(item, "SHA256SUMS");
const expected = fs.readFileSync(sumsPath, "utf8").trim().split("\n").filter(Boolean);
for (const line of expected) {
  const hash = line.slice(0, 64);
  const rel = line.slice(66);
  const file = path.join(site, rel);
  const actual = crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
  if (actual !== hash) {
    console.error(`Checksum mismatch for ${rel}`);
    process.exit(1);
  }
}
const pointer = { id, site: path.relative(root, site), restoredAt: new Date().toISOString(), verifiedFiles: expected.length };
const pointerPath = path.join(root, "artifacts", "releases", "current.json");
fs.writeFileSync(`${pointerPath}.tmp`, JSON.stringify(pointer, null, 2));
fs.renameSync(`${pointerPath}.tmp`, pointerPath);
console.log(JSON.stringify(pointer));
