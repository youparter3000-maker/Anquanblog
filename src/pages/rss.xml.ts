import type { APIRoute } from "astro";
import { getPublicArticles } from "../lib/articles";
import { SITE_NAME, absoluteUrl } from "../lib/url-policy.mjs";
import { articlePath } from "../lib/paths.mjs";

export const prerender = true;

function escapeXml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export const GET: APIRoute = async () => {
  const articles = await getPublicArticles();
  const home = absoluteUrl("/");
  const items = articles
    .map((article) => {
      const link = absoluteUrl(articlePath(article.data.slug));
      return `<item><title>${escapeXml(article.data.title)}</title><link>${escapeXml(link)}</link><guid isPermaLink="true">${escapeXml(link)}</guid><pubDate>${escapeXml(new Date(article.data.publishedAt).toUTCString())}</pubDate><description>${escapeXml(article.data.description)}</description></item>`;
    })
    .join("");
  const xml = `<?xml version="1.0" encoding="utf-8"?><rss version="2.0"><channel><title>${escapeXml(SITE_NAME)}</title><link>${escapeXml(home)}</link><description>${escapeXml("Published articles from the provisional publication. Drafts are excluded.")}</description><language>en</language>${items}</channel></rss>`;
  return new Response(xml, {
    headers: { "Content-Type": "application/rss+xml; charset=utf-8" },
  });
};
