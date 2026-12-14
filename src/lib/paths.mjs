import { SITE_NAME } from "./url-policy.mjs";

export function articlePath(slug) {
  return `/articles/${slug}/`;
}

export function articlesIndexPath(page = 1) {
  return page <= 1 ? "/articles/" : `/articles/page/${page}/`;
}

export function categoryPath(slug, page = 1) {
  return page <= 1 ? `/category/${slug}/` : `/category/${slug}/page/${page}/`;
}

export function authorPath(slug, page = 1) {
  return page <= 1 ? `/author/${slug}/` : `/author/${slug}/page/${page}/`;
}

export function titled(name, page = 1) {
  if (page > 1) return `${name}, page ${page} — ${SITE_NAME}`;
  return `${name} — ${SITE_NAME}`;
}

export function listDescription(base, page, pageCount) {
  if (page > 1) return `${base} Page ${page} of ${pageCount}.`;
  return base;
}
