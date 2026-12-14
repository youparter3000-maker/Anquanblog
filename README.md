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

The article page is a three-track grid when ads are enabled:

```
| 300px left rail | 40rem article column | 300px right rail |
```

The centre track is the reading measure. Widening the viewport adds gutter, never
line length. Below 1200px the rails are hidden and a full-width leaderboard
takes over; at 1200px and above the leaderboard is hidden and the rails take
over. With ads off, the page is one centred column and no ad element exists in
the DOM. See `docs/ads.md`.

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

`publisherId` is `null` and no network is connected. With the default config
there is no ad element in the DOM and no external request.

When a network account is approved:

1. Set `publisherId` in `src/config/ads.mjs`.
2. Add `ads.txt` with the same publisher id.
3. Rebuild with `ADS_ENABLED=true`.

`AdSlot` then renders a real ad unit, and `public/ads.js` fills it only after
the reader grants optional-script consent. See `docs/ads.md`.
