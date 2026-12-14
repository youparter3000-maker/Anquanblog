import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";

const root = path.resolve(process.env.PREVIEW_ROOT || "dist");
const host = "127.0.0.1";
const port = Number(process.env.PREVIEW_PORT || "8741");
const tokenDir = path.join(os.homedir(), ".local", "share", "provisional-field-notes");
const tokenPath = process.env.PREVIEW_TOKEN_FILE || path.join(tokenDir, "preview.token");

fs.mkdirSync(tokenDir, { recursive: true, mode: 0o700 });
if (!fs.existsSync(tokenPath)) {
  fs.writeFileSync(tokenPath, crypto.randomBytes(32).toString("hex"), { mode: 0o600 });
}
fs.chmodSync(tokenPath, 0o600);
const token = fs.readFileSync(tokenPath, "utf8").trim();

function safeEqual(left, right) {
  const a = Buffer.from(String(left));
  const b = Buffer.from(String(right));
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function authorized(req) {
  const header = req.headers.authorization || "";
  const bearer = header.startsWith("Bearer ") ? header.slice(7) : "";
  const cookie = String(req.headers.cookie || "")
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith("preview_session="));
  const fromCookie = cookie ? decodeURIComponent(cookie.slice("preview_session=".length)) : "";
  const presented = bearer || fromCookie;
  if (!presented) return false;
  return safeEqual(presented, token);
}

const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".xml": "application/xml; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".ico": "image/x-icon",
  ".png": "image/png",
  ".webp": "image/webp",
};

function headers(extra = {}) {
  return {
    "X-Content-Type-Options": "nosniff",
    "X-Robots-Tag": "noindex, nofollow",
    "Referrer-Policy": "no-referrer",
    "Cache-Control": "private, no-store",
    "Content-Security-Policy":
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
    ...extra,
  };
}

function send(res, status, body, contentType = "text/html; charset=utf-8") {
  const payload = Buffer.from(body);
  res.writeHead(status, headers({ "Content-Type": contentType, "Content-Length": payload.length }));
  res.end(payload);
}

function resolvePath(urlPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(urlPath.split("?")[0]);
  } catch {
    return { status: 400 };
  }
  if (decoded.includes("\0")) return { status: 400 };
  const segments = decoded.split("/").filter(Boolean);
  if (segments.some((segment) => segment === "..")) return { status: 404 };
  const candidate = path.resolve(root, segments.join("/"));
  if (candidate !== root && !candidate.startsWith(root + path.sep)) return { status: 404 };
  const wantsSlash = decoded.endsWith("/") || decoded === "/";
  if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return { file: candidate };
  const index = path.join(candidate, "index.html");
  if (fs.existsSync(index)) {
    if (!wantsSlash) return { redirect: `${decoded.replace(/\/$/, "")}/` };
    return { file: index };
  }
  return { status: 404 };
}

const notFoundBody = fs.existsSync(path.join(root, "404.html"))
  ? fs.readFileSync(path.join(root, "404.html"))
  : Buffer.from("<!doctype html><title>Page not found</title><h1>Page not found</h1>");

const server = http.createServer((req, res) => {
  if (!authorized(req)) {
    send(
      res,
      401,
      "<!DOCTYPE html><html lang=\"en\"><head><meta charset=\"utf-8\"><title>Unauthorized</title></head><body><h1>Unauthorized</h1><p>This preview requires workspace authorization.</p></body></html>",
    );
    console.log(`${req.method} ${req.url?.split("?")[0]} 401`);
    return;
  }
  const target = resolvePath(req.url || "/");
  if (target.redirect) {
    res.writeHead(308, headers({ Location: target.redirect }));
    res.end();
    console.log(`${req.method} ${req.url?.split("?")[0]} 308`);
    return;
  }
  if (!target.file) {
    res.writeHead(target.status || 404, headers({ "Content-Type": "text/html; charset=utf-8" }));
    res.end(notFoundBody);
    console.log(`${req.method} ${req.url?.split("?")[0]} ${target.status || 404}`);
    return;
  }
  const body = fs.readFileSync(target.file);
  const type = types[path.extname(target.file)] || "application/octet-stream";
  res.writeHead(200, headers({ "Content-Type": type, "Content-Length": body.length }));
  res.end(body);
  console.log(`${req.method} ${req.url?.split("?")[0]} 200`);
});

server.listen(port, host, () => {
  console.log(`preview listening on http://${host}:${port} auth=required root=${root}`);
});
