// @ts-check
import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";
import { unified } from "@astrojs/markdown-remark";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { resolveOrigin } from "./src/lib/url-policy.mjs";

const root = path.dirname(fileURLToPath(import.meta.url));

function rehypeWrapTables() {
  /** @param {import("hast").Root | import("hast").Element} node */
  function walk(node) {
    if (!node || !("children" in node) || !node.children) return;
    for (let i = 0; i < node.children.length; i += 1) {
      const child = node.children[i];
      if (child.type === "element" && child.tagName === "table") {
        node.children[i] = {
          type: "element",
          tagName: "div",
          properties: { className: ["table-scroll"], tabIndex: 0 },
          children: [child],
        };
      } else if (child.type === "element") {
        walk(child);
      }
    }
  }
  return (tree) => walk(tree);
}

function rehypeExternalLinks() {
  /** @param {import("hast").Root | import("hast").Element} node */
  function walk(node) {
    if (!node || !("children" in node) || !node.children) return;
    for (const child of node.children) {
      if (child.type !== "element") continue;
      if (child.tagName === "a") {
        const href = String(child.properties?.href || "");
        if (/^https?:\/\//i.test(href)) {
          const current = child.properties.rel;
          const parts = Array.isArray(current) ? current.map(String) : String(current || "").split(/\s+/);
          const rel = [...new Set([...parts.filter(Boolean), "noreferrer"])];
          child.properties.rel = rel.join(" ");
        }
      }
      walk(child);
    }
  }
  return (tree) => walk(tree);
}

export default defineConfig({
  site: resolveOrigin(),
  trailingSlash: "always",
  output: "static",
  outDir: process.env.OUT_DIR ? path.resolve(process.env.OUT_DIR) : path.resolve(root, "dist"),
  build: { format: "directory" },
  integrations: [
    sitemap({
      filter: (page) => !/indexing-policy\.json$/.test(page) && !page.endsWith(".xml") && !page.includes("/404"),
    }),
  ],
  markdown: {
    processor: unified({
      rehypePlugins: [rehypeWrapTables, rehypeExternalLinks],
    }),
  },
});
