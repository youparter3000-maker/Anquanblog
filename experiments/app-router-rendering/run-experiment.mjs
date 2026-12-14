import { spawn } from "node:child_process";
import { mkdir, writeFile, readFile, rm, copyFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";

const root = path.dirname(fileURLToPath(import.meta.url));
const runId = process.env.RESULT_RUN_ID || new Date().toISOString().replace(/[:.]/g, "");
const results = path.join(root, "results", "runs", runId);
const port = 3211;
const host = "127.0.0.1";

await mkdir(path.join(results, "failed"), { recursive: true });
await mkdir(path.join(results, "success"), { recursive: true });

function sha256(text) {
  return createHash("sha256").update(text).digest("hex");
}

function run(command, args, { allowFail = false, logName, env = {} } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: root,
      env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1", ...env },
    });
    let output = "";
    child.stdout.on("data", (chunk) => {
      output += chunk;
    });
    child.stderr.on("data", (chunk) => {
      output += chunk;
    });
    child.on("error", reject);
    child.on("close", async (code) => {
      if (logName) await writeFile(path.join(results, logName), output);
      if (code !== 0 && !allowFail) {
        reject(new Error(`${command} ${args.join(" ")} exited ${code}`));
        return;
      }
      resolve({ code: code ?? 1, output });
    });
  });
}

async function walk(dir) {
  const found = [];
  let entries = [];
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return found;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) found.push(...(await walk(full)));
    else found.push(full);
  }
  return found;
}

function parseRoutes(output) {
  const routes = [];
  const re = /[○●◐ƒ]\s+(\/\S*)/g;
  for (const match of output.matchAll(re)) {
    routes.push({ symbol: match[0].trim().split(/\s+/)[0], path: match[1] });
  }
  return routes;
}

async function curlSave(url, outBase, cookie) {
  const args = ["-sS", "--http1.1", "--max-time", "20", "-D", `${outBase}.headers`, "-o", `${outBase}.body.html`];
  if (cookie) args.push("--cookie", cookie);
  args.push(url);
  await run("curl", args, { logName: `${path.basename(outBase)}.curl.log` });
}

await copyFile(path.join(root, "next.config.ts"), path.join(results, "next.config.ts"));
await mkdir(path.join(root, "app/reads-cookies"), { recursive: true });
await copyFile(
  path.join(root, "fixture/reads-cookies-blocking.tsx"),
  path.join(root, "app/reads-cookies/page.tsx"),
);

const nextPkg = JSON.parse(await readFile(path.join(root, "node_modules/next/package.json"), "utf8"));
const reactPkg = JSON.parse(await readFile(path.join(root, "node_modules/react/package.json"), "utf8"));
const environment = {
  node: process.version,
  platform: process.platform,
  arch: process.arch,
  next: nextPkg.version,
  react: reactPkg.version,
  command: "node run-experiment.mjs",
  cwd: root,
  cacheComponents: true,
  partialPrefetching: true,
    configSource:
      "cacheComponents and partialPrefetching are the create-next-app 16.4.5 defaults. turbopack.root is set to this fixture directory so the parent publication lockfile is not selected as the workspace root.",
  layoutDeviation:
    "app/layout.tsx does not import next/font/google, so this build does not contact Google Fonts. Route files under test are the fixture copies.",
  startedAt: new Date().toISOString(),
};

await rm(path.join(root, ".next"), { recursive: true, force: true });
const phaseB = await run("npx", ["next", "build"], {
  allowFail: true,
  logName: "failed/phase-b-blocking-build.log",
});
await copyFile(
  path.join(root, "app/reads-cookies/page.tsx"),
  path.join(results, "phase-b-page.tsx"),
);

await copyFile(
  path.join(root, "fixture/reads-cookies-suspense.tsx"),
  path.join(root, "app/reads-cookies/page.tsx"),
);
await rm(path.join(root, ".next"), { recursive: true, force: true });
const phaseC = await run("npx", ["next", "build"], {
  allowFail: true,
  logName: "success/phase-c-suspense-build.log",
});
await copyFile(
  path.join(root, "app/reads-cookies/page.tsx"),
  path.join(results, "phase-c-page.tsx"),
);

const htmlFiles = (await walk(path.join(root, ".next"))).filter((file) => file.endsWith(".html"));
const htmlNotes = [];
for (const file of htmlFiles) {
  const body = await readFile(file, "utf8");
  htmlNotes.push({
    path: path.relative(root, file),
    bytes: Buffer.byteLength(body),
    sha256: sha256(body),
    containsPrerenderedMarker: body.includes("PRERENDERED_MARKER"),
    containsCookieShellMarker: body.includes("COOKIE_SHELL_MARKER"),
    containsThemeNone: body.includes("theme=none"),
    containsThemeLab: body.includes("theme=lab"),
    containsThemeLoading: body.includes("theme=loading"),
  });
}
await writeFile(path.join(results, "prerendered-html-notes.json"), JSON.stringify(htmlNotes, null, 2));

let server = null;
const responses = [];
try {
  if (phaseC.code === 0) {
    server = spawn("npx", ["next", "start", "-H", host, "-p", String(port)], {
      cwd: root,
      env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
    });
    let serverLog = "";
    server.stdout.on("data", (chunk) => {
      serverLog += chunk;
    });
    server.stderr.on("data", (chunk) => {
      serverLog += chunk;
    });
    const deadline = Date.now() + 30000;
    let ready = false;
    while (Date.now() < deadline) {
      try {
        const probe = await fetch(`http://${host}:${port}/`);
        if (probe.status > 0) {
          ready = true;
          break;
        }
      } catch {
        await new Promise((resolve) => setTimeout(resolve, 300));
      }
    }
    if (!ready) {
      await writeFile(path.join(results, "next-start.log"), serverLog);
      throw new Error("next start did not accept connections");
    }

    const cases = [
      ["prerendered-no-cookie", `http://${host}:${port}/prerendered`, undefined],
      ["cookies-no-cookie", `http://${host}:${port}/reads-cookies`, undefined],
      ["cookies-theme-lab", `http://${host}:${port}/reads-cookies`, "theme=lab"],
      ["cookies-theme-other", `http://${host}:${port}/reads-cookies`, "theme=other"],
    ];
    for (const [name, url, cookie] of cases) {
      const outBase = path.join(results, name);
      await curlSave(url, outBase, cookie);
      const headers = await readFile(`${outBase}.headers`, "utf8");
      const body = await readFile(`${outBase}.body.html`, "utf8");
      const headerMap = {};
      for (const line of headers.split(/\r?\n/)) {
        const index = line.indexOf(":");
        if (index === -1) continue;
        const key = line.slice(0, index).toLowerCase();
        const value = line.slice(index + 1).trim();
        headerMap[key] = headerMap[key] ? `${headerMap[key]}, ${value}` : value;
      }
      responses.push({
        name,
        url,
        cookie: cookie ?? null,
        statusLine: headers.split(/\r?\n/)[0].trim(),
        bytes: Buffer.byteLength(body),
        headers: {
          "cache-control": headerMap["cache-control"] ?? null,
          "content-type": headerMap["content-type"] ?? null,
          "x-nextjs-cache": headerMap["x-nextjs-cache"] ?? null,
          "x-nextjs-prerender": headerMap["x-nextjs-prerender"] ?? null,
          "x-nextjs-postponed": headerMap["x-nextjs-postponed"] ?? null,
        },
        containsThemeLab: body.includes("theme=lab"),
        containsThemeOther: body.includes("theme=other"),
        containsThemeNone: body.includes("theme=none"),
        containsThemeLoading: body.includes("theme=loading"),
        containsSubstringLab: body.includes("lab"),
        containsPrerenderedMarker: body.includes("PRERENDERED_MARKER"),
        containsCookieShellMarker: body.includes("COOKIE_SHELL_MARKER"),
      });
    }
    await writeFile(path.join(results, "next-start.log"), serverLog);
  }
} finally {
  if (server) server.kill("SIGTERM");
}

const phaseCRoutes = parseRoutes(phaseC.output);
const summary = {
  status: phaseC.code === 0 && responses.length === 4 ? "complete" : "incomplete",
  runId,
  environment,
  finishedAt: new Date().toISOString(),
  phaseB: {
    description:
      "reads-cookies page calls cookies() in the page component with no Suspense boundary",
    exitCode: phaseB.code,
    log: `results/runs/${runId}/failed/phase-b-blocking-build.log`,
    logSha256: sha256(phaseB.output),
    mentionedCookies: phaseB.output.includes("cookies()"),
    mentionedSuspense: phaseB.output.includes("Suspense"),
  },
  phaseC: {
    description: "the cookies() read is inside <Suspense>",
    exitCode: phaseC.code,
    log: `results/runs/${runId}/success/phase-c-suspense-build.log`,
    logSha256: sha256(phaseC.output),
    routes: phaseCRoutes,
  },
  prerenderedHtml: htmlNotes,
  responses,
  limitations: [
    "One local Node process on this VM. This is not a production deployment and not a benchmark.",
    "cacheComponents and partialPrefetching are the create-next-app 16.4.5 defaults. A project that turns Cache Components off is a different setup and was not measured.",
    "The layout does not load Google fonts, so font fetching is outside this result.",
    "Request evidence is next start on 127.0.0.1, not a CDN or hosting platform.",
    "Route symbols and error text are whatever this build printed. Docs were used to choose the fixture, not to fill in missing output.",
  ],
};

await writeFile(path.join(results, "summary.json"), JSON.stringify(summary, null, 2));
await writeFile(path.join(results, "environment.json"), JSON.stringify(environment, null, 2));
await writeFile(path.join(root, "results", "LATEST.txt"), `${runId}\n`);

const svgRows = phaseCRoutes
  .map((route, index) => {
    const y = 48 + index * 28;
    return `<text x="24" y="${y}" font-size="16" font-family="ui-monospace, monospace">${route.symbol} ${route.path}</text>`;
  })
  .join("\n");
const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="640" height="${Math.max(120, 64 + phaseCRoutes.length * 28)}" viewBox="0 0 640 ${Math.max(120, 64 + phaseCRoutes.length * 28)}" role="img">
<title>Route symbols printed by next build in phase C</title>
<rect width="100%" height="100%" fill="#f6f3ec"/>
<text x="24" y="28" font-size="16" font-family="Palatino, Georgia, serif">Phase C route table (local next build)</text>
${svgRows || '<text x="24" y="64" font-size="16">No route symbols parsed</text>'}
</svg>
`;
await mkdir(path.join(root, "../../public/figures"), { recursive: true });
await writeFile(path.join(root, "../../public/figures/app-router-route-table.svg"), svg);
await writeFile(path.join(results, "app-router-route-table.svg"), svg);

console.log(JSON.stringify({ status: summary.status, runId, phaseB: phaseB.code, phaseC: phaseC.code, routes: phaseCRoutes }, null, 2));
process.exit(summary.status === "complete" ? 0 : 1);
