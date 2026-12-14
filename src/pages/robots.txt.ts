import type { APIRoute } from "astro";
import { absoluteUrl } from "../lib/url-policy.mjs";

export const prerender = true;

export const GET: APIRoute = () => {
  const body = `# Indexing is declared with meta name="robots" and, on the workspace preview, X-Robots-Tag.
# This file intentionally allows fetching. A deny-all rule is not the noindex control and is not access control.
User-agent: *
Allow: /

Sitemap: ${absoluteUrl("/sitemap-index.xml")}
`;
  return new Response(body, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
};
