# Temporary origin

`SITE_ORIGIN` defaults to `https://origin.invalid`. That host is reserved and means "not a real site." Canonical URLs, sitemap locations, RSS links, Open Graph URLs, and JSON-LD URLs all use this value plus the same path helper.

The helper keeps the scheme and host exactly as configured. It does not add or remove `www`. Page paths end with `/`. Files such as `/rss.xml` do not gain a second slash.

Switching is `SITE_ORIGIN=https://some-host.example npm run build`. A test build uses `https://fixture-origin.test` and checks that the HTML changes with it. That fixture is not the production domain. The production domain is unknown, so no build in this milestone is a final canonical configuration.

`SITE_MODE=staging` is the default. Its pages use `noindex, nofollow` because the mode is staging. `SITE_MODE=production` still emits `noindex, nofollow`, for a different reason: the production unblock checklist is pending. Those two checks are separate. See `docs/production-unblock.md`.
