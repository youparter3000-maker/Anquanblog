# Provisional Field Notes

English technical publication, static Astro site. The name is a working title. The production domain is not configured. The default origin is `https://origin.invalid`.

This repository is a private Origin draft. It is not a public deployment. The preview server binds to `127.0.0.1` only and requires a workspace-local token. That is not a remotely accessible private URL.

## Commands

```bash
npm ci
npm run build
npm run typecheck
node scripts/preview-server.mjs
npm run unblock
npm run test:acceptance
npm run intake:article -- --file <draft.md>
```

`npm run test:acceptance` is `npm run test:acceptance` in package.json as `node scripts/acceptance.mjs`. Use:

```bash
ACCEPTANCE_RUN_ID=<unique-id> npm run test:acceptance
```

`ACCEPTANCE_RUN_ID` is required so a run cannot overwrite historical evidence.
The preview token is created at `~/.local/share/provisional-field-notes/preview.token` and is not printed.

## Layout

Articles use a centred reading column up to 40rem wide. When enabled, one
responsive ad slot follows the article summary and scrolls with the text.
The default build renders the article without an ad element or reserved space.
See `docs/ads.md`.

## Daily articles

Articles are translated from the owner's Feishu notes and published one per
day by a scheduled task. `scripts/intake-article.mjs` validates a draft against
the site schema before it is written into `src/content/articles`. It rejects a
draft with a missing field, a bad slug, a short body, or an empty source list,
and it never writes a file that fails validation.

## Experiment

The sample article records run `20261109T160600Z` under `experiments/app-router-rendering/results/runs/20261109T160600Z/`. Failed and successful build logs are in `failed/` and `success/`. Reproduce with:

```bash
cd experiments/app-router-rendering
npm ci
RESULT_RUN_ID=another-run-id node run-experiment.mjs
```

## Same URL at every width

There is no mobile subdomain and no separate application host. Navigation wraps so every item stays on screen. Code blocks and tables scroll inside their own regions. Viewport checks in the acceptance script are Chromium viewport emulation, not physical devices.

## CMS

Browser CMS editing is blocked. See `docs/cms-feasibility.md` and `docs/wordpress-fallback.md`. Do not treat a local Decap proxy as an authenticated CMS.

## Not done

No DNS, Search Console, or ad-network setup is configured. `/srv/english-tech-blog` was not created.

## Deploy

Cloudflare Pages, static output from `dist/`. See `docs/deploy-cloudflare.md` for
the project settings, the environment variables for staging and production, and
the custom-domain steps.

A production build stays `noindex, nofollow` until all five gates pass:
`SITE_MODE=production`, a real `SITE_ORIGIN`, `PRODUCTION_ORIGIN_CONFIRMED=yes`,
`SEARCH_CONSOLE_CONFIRMED=yes`, `DOMAIN_DNS_CONFIRMED=yes`. Setting only
`SITE_MODE=production` does not make the site indexable.

## Ads

The Privacy Policy at `/privacy/` describes hosting and how advertising may
use cookies. The ad network is disconnected by default. For a layout preview,
build with `ADS_ENABLED=true` and leave the IDs unset.
See `docs/ads.md` for the steps required before enabling live ads.
