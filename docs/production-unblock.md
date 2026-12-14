# Production unblock

Run `npm run unblock`. It writes `artifacts/evidence/production-unblock.json`
and exits 2 while indexing is not allowed.

The checklist does not read `robots.txt`. A `Disallow` rule is not noindex and
is not access control. Staging noindex is the meta robots tag on a staging
build, plus `X-Robots-Tag` on the preview server.

## Gates

A production build emits `index, follow` only when every gate passes. Each gate
is a separate claim by the operator; the build cannot verify any of them.

| Gate | Set by | Blocks when |
| --- | --- | --- |
| `SITE_MODE=production` | build environment | unset (defaults to staging) |
| `origin_not_temporary` | `SITE_ORIGIN` | host is `origin.invalid`, `localhost`, `*.local`, `*.test`, `*.invalid` |
| `origin_confirmed` | `PRODUCTION_ORIGIN_CONFIRMED=yes` | unset |
| `search_console` | `SEARCH_CONSOLE_CONFIRMED=yes` | unset |
| `dns` | `DOMAIN_DNS_CONFIRMED=yes` | unset |

`SITE_MODE=production` alone does **not** make the site indexable. A
half-configured deploy stays noindexed on purpose.

## Current state

None of the production values are set in this repository. The default origin is
`https://origin.invalid`. Every build is staging and every page is
`noindex, nofollow`.

## Verifying a deploy

```bash
curl -s https://your-domain.example/ | grep -o '<meta name="robots" content="[^"]*"'
```

Expected once the gates are set: `<meta name="robots" content="index, follow"`.

Expected before that: `<meta name="robots" content="noindex, nofollow"`.

Also check one article page: the canonical URL must be the real domain, not
`origin.invalid`. A wrong origin produces wrong canonicals and a wrong sitemap.

## Ads stay off

This checklist does not turn ads on. Ad state is a separate flag
(`ADS_ENABLED`) and a separate account id. See `docs/ads.md`.

## Deploy

See `docs/deploy-cloudflare.md` for the Cloudflare Pages settings and the exact
environment variables for staging and production.
