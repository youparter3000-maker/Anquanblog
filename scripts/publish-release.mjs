import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import os from "node:os";
import { fileURLToPath } from "node:url";

const root = process.cwd();
// Run the local astro CLI with the current node binary. Invoking "npx" fails
// on Windows because the runner is a .cmd shim that spawnSync cannot execute
// without a shell (ENOENT or EINVAL, with an empty log).
const ASTRO_BIN = path.join(root, "node_modules", "astro", "bin", "astro.mjs");
const releases = path.join(root, "artifacts", "releases");
const args = process.argv.slice(2);
const fromIndex = args.indexOf("--from-dir");
const doBuild = args.includes("--build");

function filesIn(dir) {
  const found = [];
  for (const name of fs.readdirSync(dir).sort()) {
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) found.push(...filesIn(full));
    else found.push(full);
  }
  return found;
}

function checksums(dir) {
  return (
    filesIn(dir)
      .map((file) => {
        const hash = crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
        const rel = path.relative(dir, file).split(path.sep).join("/");
        return `${hash}  ${rel}`;
      })
      .join("\n") + "\n"
  );
}

function publishDir(src) {
  const id = `${new Date().toISOString().replace(/[:.]/g, "")}-${crypto.randomBytes(3).toString("hex")}`;
  const dest = path.join(releases, "items", id);
  const site = path.join(dest, "site");
  fs.mkdirSync(site, { recursive: true });
  fs.cpSync(src, site, { recursive: true });
  const sums = checksums(site);
  fs.writeFileSync(path.join(dest, "SHA256SUMS"), sums);
  const manifest = {
    id,
    createdAt: new Date().toISOString(),
    sumsSha256: crypto.createHash("sha256").update(sums).digest("hex"),
    fileCount: sums.trim().split("\n").filter(Boolean).length,
  };
  fs.writeFileSync(path.join(dest, "manifest.json"), JSON.stringify(manifest, null, 2));
  const pointer = { id, site: path.relative(root, site) };
  fs.mkdirSync(releases, { recursive: true });
  const pointerPath = path.join(releases, "current.json");
  fs.writeFileSync(`${pointerPath}.tmp`, JSON.stringify(pointer, null, 2));
  fs.renameSync(`${pointerPath}.tmp`, pointerPath);
  console.log(JSON.stringify(pointer));
}

function failAndLeaveCurrent(message) {
  console.error(message);
  process.exit(1);
}

if (fromIndex !== -1) {
  if (process.env.SIMULATE_BUILD_FAILURE === "1") {
    failAndLeaveCurrent("Simulated failure before replacing the current release.");
  }
  publishDir(path.resolve(args[fromIndex + 1]));
} else if (doBuild) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "pfn-build-"));
  const result = spawnSync(process.execPath, [ASTRO_BIN, "build"], {
    cwd: root,
    env: { ...process.env, OUT_DIR: temp },
    stdio: "inherit",
  });
  if (result.status !== 0) {
    fs.rmSync(temp, { recursive: true, force: true });
    failAndLeaveCurrent("Build failed. The current release was not replaced.");
  }
  if (process.env.SIMULATE_BUILD_FAILURE === "1") {
    fs.rmSync(temp, { recursive: true, force: true });
    failAndLeaveCurrent("Simulated failure after a successful build. The current release was not replaced.");
  }
  publishDir(temp);
  fs.rmSync(temp, { recursive: true, force: true });
} else if (process.env.SIMULATE_BUILD_FAILURE === "1") {
  failAndLeaveCurrent("Simulated failure. The current release was not replaced.");
} else {
  publishDir(path.join(root, "dist"));
}
