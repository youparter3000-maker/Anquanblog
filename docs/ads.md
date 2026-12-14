# Article advertising

Articles reserve one responsive display ad immediately after the summary when
advertising is enabled. The slot stays inside the centred reading column and
scrolls with the article at every screen width. List and informational pages
have no ad slots.

## Preview

`ADS_ENABLED=true npm run build` renders an “Ad space” placeholder when either
the publisher or ad unit ID is missing. The placeholder makes no ad network
requests. The default build has no slot, reserved space, or ad scripts.

## Before enabling live ads

1. Verify the domain in AdSense and wait for the site to reach **Ready**.
2. Create one responsive display ad unit. Set its ID and the publisher ID in
   `src/config/ads.mjs` and put the authorized seller record supplied by
   AdSense in `public/ads.txt`.
3. Review the public Privacy Policy against the actual advertising setup.
   Follow [Google’s consent platform requirements](https://support.google.com/adsense/answer/13554116)
   when serving ads to visitors in the EEA, UK, or Switzerland.
4. Enable `ADS_ENABLED=true` only after the site, content, and consent flows
   have been verified with the network configuration.

## Local consent controls

`public/consent.js` stores the visitor’s choice in browser local storage. The
site shows its footer controls when both ad IDs are configured and ads are
enabled. The article’s ad adapter can request the Google script after consent.
These controls implement the blog’s local opt-in and are separate from
Google-certified consent management.
