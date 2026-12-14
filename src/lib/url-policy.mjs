export const SITE_NAME = "Provisional Field Notes";
export const TEMPORARY_ORIGIN = "https://origin.invalid";

export function resolveOrigin(env = process.env) {
  const raw = (env.SITE_ORIGIN || TEMPORARY_ORIGIN).trim();
  const url = new URL(raw);
  if (url.username || url.password || url.search || url.hash || (url.pathname !== "/" && url.pathname !== "")) {
    throw new Error("SITE_ORIGIN must be scheme plus host only, with no path, query, user, or hash");
  }
  return url.origin;
}

export function pagePath(pathname) {
  if (!pathname.startsWith("/")) throw new Error(`Path must start with /: ${pathname}`);
  if (pathname === "/") return "/";
  if (/\.[a-z0-9]+$/i.test(pathname)) return pathname;
  return pathname.endsWith("/") ? pathname : `${pathname}/`;
}

export function absoluteUrl(pathname, origin = resolveOrigin()) {
  return origin + pagePath(pathname);
}
