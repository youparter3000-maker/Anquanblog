#!/usr/bin/env node
// Daily article intake.
//
// Takes a Markdown file (the translated article body plus its frontmatter)
// and validates it against the site schema before it is moved into
// src/content/articles. Nothing is written unless every rule passes.
//
// Usage:
//   node scripts/intake-article.mjs --file <path-to-draft.md>
//   node scripts/intake-article.mjs --file <path> --dry-run
//
// The draft file must already contain the full frontmatter block. This
// script does not invent titles, categories, dates, or sources. If a
// required field is missing it fails and says which one.

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const root = process.cwd();
const articlesDir = path.join(root, "src/content/articles");

function parseArgs(argv) {
  const args = { file: null, dryRun: false };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--file") args.file = argv[++i];
    else if (argv[i] === "--dry-run") args.dryRun = true;
    else throw new Error(`Unknown argument: ${argv[i]}`);
  }
  if (!args.file) throw new Error("Usage: node scripts/intake-article.mjs --file <path> [--dry-run]");
  return args;
}

// Minimal YAML frontmatter reader. It handles the subset the site schema
// uses: scalars, quoted strings, nested maps and lists of maps. It is
// deliberately small so a malformed draft produces a clear message instead
// of a silently wrong parse.
function parseFrontmatter(raw) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(raw);
  if (!match) throw new Error("Draft has no YAML frontmatter block.");
  const block = match[1];
  const body = raw.slice(match[0].length);
  const lines = block.split(/\r?\n/);
  const data = {};
  let listKey = null;
  let currentItem = null;

  const flushItem = () => {
    if (listKey && currentItem) {
      data[listKey].push(currentItem);
      currentItem = null;
    }
  };

  for (const line of lines) {
    if (!line.trim() || line.trim().startsWith("#")) continue;

    // A list item starts with "- ". Everything that follows belongs to it.
    const listItem = /^\s*-\s+(.*)$/.exec(line);
    if (listItem) {
      flushItem();
      currentItem = {};
      const kv = /^([A-Za-z0-9_]+):\s*(.*)$/.exec(listItem[1]);
      if (!kv) throw new Error(`Cannot read list item: ${line}`);
      currentItem[kv[1]] = coerce(kv[2]);
      continue;
    }

    // A plain key. It may be indented when it belongs to the current list
    // item. Only an indented key belongs to the item: a key at column 0
    // starts a new top-level field and closes the list first.
    const kv = /^(\s*)([A-Za-z0-9_]+):\s*(.*)$/.exec(line);
    if (!kv) throw new Error(`Cannot read frontmatter line: ${line}`);
    const key = kv[2];
    const value = kv[3];

    if (kv[1].length > 0 && currentItem) {
      currentItem[key] = coerce(value);
      continue;
    }
    flushItem();
    listKey = null;
    if (value === "") {
      flushItem();
      listKey = key;
      data[key] = [];
      continue;
    }
    listKey = null;
    data[key] = coerce(value);
  }
  flushItem();
  return { data, body };
}

function coerce(value) {
  const v = value.trim();
  if (v === "[]") return [];
  if (v === "{}") return {};
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
    return v.slice(1, -1);
  }
  if (v === "true") return true;
  if (v === "false") return false;
  if (/^-?\d+(\.\d+)?$/.test(v)) return Number(v);
  return v;
}

function slugify(value) {
  return value
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const REQUIRED = [
  "title",
  "description",
  "slug",
  "category",
  "authorId",
  "status",
  "review",
  "editorialVersion",
  "publishedAt",
  "updatedAt",
];

function validate(data, body) {
  const problems = [];
  for (const key of REQUIRED) {
    if (data[key] === undefined || data[key] === "") problems.push(`Missing required field: ${key}`);
  }
  if (data.slug && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(data.slug)) {
    problems.push(`slug "${data.slug}" must be lowercase kebab-case. Suggested: ${slugify(data.slug)}`);
  }
  if (data.status && !["draft", "in_review", "published"].includes(data.status)) {
    problems.push(`status must be draft, in_review, or published. Got: ${data.status}`);
  }
  if (data.review && !["pending", "approved"].includes(data.review)) {
    problems.push(`review must be pending or approved. Got: ${data.review}`);
  }
  if (data.status === "published" && data.review !== "approved") {
    problems.push("A published article must have review: approved.");
  }
  if (data.review === "approved" && data.status !== "published") {
    problems.push("review: approved is only valid with status: published.");
  }
  for (const key of ["publishedAt", "updatedAt"]) {
    if (data[key] && Number.isNaN(Date.parse(data[key]))) {
      problems.push(`${key} is not a parseable date: ${data[key]}`);
    }
  }
  if (!Array.isArray(data.sources) || data.sources.length === 0) {
    problems.push("sources must be a non-empty list. At minimum cite the original Feishu document.");
  } else {
    data.sources.forEach((source, index) => {
      if (!source || !source.title || !source.url) {
        problems.push(`sources[${index}] needs a title and a url.`);
      } else if (!/^https?:\/\//i.test(source.url)) {
        problems.push(`sources[${index}].url must be an http(s) URL. Got: ${source.url}`);
      }
      if (!source.accessed || !/^\d{4}-\d{2}-\d{2}$/.test(source.accessed)) {
        problems.push(`sources[${index}].accessed must be YYYY-MM-DD.`);
      }
    });
  }
  if (data.corrections !== undefined && !Array.isArray(data.corrections)) {
    problems.push("corrections must be a list when present.");
  }
  if (!body.trim()) problems.push("Article body is empty.");
  if (body.length < 200) {
    problems.push(`Article body is only ${body.length} characters. That looks too short for a published article.`);
  }
  return problems;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const raw = fs.readFileSync(path.resolve(args.file), "utf8");
  const { data, body } = parseFrontmatter(raw);

  const problems = validate(data, body);
  if (problems.length > 0) {
    console.error("Intake rejected. The draft was not written.\n");
    for (const problem of problems) console.error(`  - ${problem}`);
    console.error("");
    process.exit(1);
  }

  const target = path.join(articlesDir, `${data.slug}.md`);
  if (fs.existsSync(target) && !args.dryRun) {
    const existing = fs.readFileSync(target, "utf8");
    const existingHash = crypto.createHash("sha256").update(existing).digest("hex");
    const incomingHash = crypto.createHash("sha256").update(raw).digest("hex");
    if (existingHash === incomingHash) {
      console.log(`No change. ${data.slug}.md is already identical.`);
      return;
    }
    const backup = path.join(articlesDir, `${data.slug}.md.bak`);
    fs.copyFileSync(target, backup);
    console.log(`Existing article replaced. Backup written to ${path.relative(root, backup)}`);
  }

  if (args.dryRun) {
    console.log(`Dry run. ${data.slug}.md would be written to ${path.relative(root, target)}.`);
    console.log(`Title: ${data.title}`);
    console.log(`Category: ${data.category}  Author: ${data.authorId}  Status: ${data.status}/${data.review}`);
    console.log(`Body length: ${body.length} characters`);
    return;
  }

  fs.writeFileSync(target, raw);
  console.log(`Written: ${path.relative(root, target)}`);
  console.log(`Title: ${data.title}`);
  console.log(`Slug: ${data.slug}`);
}

main();
