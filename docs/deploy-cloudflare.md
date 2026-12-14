# Cloudflare Pages deployment

Static Astro build. Output directory is `dist/`. No server runtime, no
functions, no redirects needed. Every route is a real HTML file with a
trailing-slash directory index.

## Why Cloudflare Pages

- Free tier covers this site: unlimited requests, 500 builds per month.
- Automatic HTTPS on both `*.pages.dev` and a custom domain.
- Global CDN. `Cache-Control` is handled by the platform; no origin server.
- A failed build does not replace the last successful deployment. Cloudflare
  keeps the previous deployment and its preview URL.
- `_headers` and `_redirects` in the output directory are honored.

## Project settings

| Setting | Value |
| --- | --- |
| Framework preset | Astro |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Node version | `22` (set `NODE_VERSION=22` in environment variables) |

## Environment variables

Set these in the Pages dashboard under Settings → Environment variables.
They apply at build time. Astro reads them during `astro build`.

### Preview (every non-production branch)

```
SITE_MODE=staging
SITE_ORIGIN=https://<project>.pages.dev
```

`staging` keeps `noindex, nofollow` on every page. A preview deployment is
never indexed. This is the default and it is the safe state.

### Production (the `main` branch)

Only set these once the domain resolves and Search Console is verified:

```
SITE_MODE=production
SITE_ORIGIN=https://your-domain.example
PRODUCTION_ORIGIN_CONFIRMED=yes
SEARCH_CONSOLE_CONFIRMED=yes
DOMAIN_DNS_CONFIRMED=yes
```

All five values are required. `indexing-policy.mjs` refuses to emit
`index, follow` unless every gate passes. Setting only `SITE_MODE=production`
leaves the build noindexed, which is intentional: a half-configured deploy
must not start indexing.

Verify after deploy:

```bash
curl -s https://your-domain.example/ | grep -o '<meta name="robots" content="[^"]*"'
# expected: <meta name="robots" content="index, follow"
```

## First deploy

```bash
npm ci
npm run build
npx wrangler pages deploy dist --project-name=<project>
```

Or connect the repository in the dashboard and let Pages build on every push.
The build command and output directory are the two values in the table above.

## Custom domain

1. Pages dashboard → your project → Custom domains → Set up a domain.
2. Add a `CNAME` record for `www` (or an apex `A`/`CNAME` flattening record)
   pointing at `<project>.pages.dev`. Cloudflare issues a certificate
   automatically once the record resolves.
3. Wait for the certificate state to read "Active".
4. Rebuild with the production environment variables above.
5. Confirm the canonical host. `SITE_ORIGIN` must be scheme plus host with no
   trailing path. Decide once whether the canonical host has `www`; do not
   serve both without a redirect.

## Caching

`public/_headers` sets long-lived caching for static assets and no caching
for HTML. HTML must revalidate so a new deploy is visible immediately.

## Notes on this site

- `trailingSlash: "always"` in `astro.config.mjs`. A request for
  `/articles/foo` gets a redirect to `/articles/foo/` from the platform.
- `build.format: "directory"` writes `articles/foo/index.html`, which is what
  Pages serves at `/articles/foo/`.
- The sitemap is generated at build time and uses `SITE_ORIGIN`. A wrong
  origin produces wrong canonical URLs and a wrong sitemap. Check one page
  after every deploy.

## Not covered here

- DNS changes. Those are made at the registrar or DNS host, not in this repo.
- Search Console verification. The `SEARCH_CONSOLE_CONFIRMED` variable is a
  claim by the operator, not a check this build performs.
- Ad network approval. See `docs/ads.md`.
