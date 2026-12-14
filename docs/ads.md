# Ad layout contract

This describes where ad space is allowed to appear and how it behaves. It is a
layout rule, not a network configuration. Nothing here loads an ad script.

## Grid

The article page uses a three-track grid when ads are enabled:

```
| 300px left rail | 40rem article column | 300px right rail |
```

The centre track is the reading measure. Widening the viewport adds gutter,
never line length, so a code block never gets wider than the prose column.

Tracks are fixed, not fluid. A 300px rail fits the 160x600 and 300x600
skyscraper creatives that networks actually have inventory for.

The rails are `position: sticky` and start level with the main column, so a
skyscraper stays visible while a long article scrolls.

## Placements

Placements are declared in `src/config/ads.mjs`, not in CSS.

| id | column | desktop size | mobile size |
| --- | --- | --- | --- |
| `rail-left` | left rail | 300x600 | hidden |
| `rail-right` | right rail | 300x600 | hidden |
| `article-after-lede` | inline | up to 336 wide, 280 tall | 336x160 |
| `inline-mobile-leaderboard` | inline | hidden | full width, 90 tall |

`inline-mobile-leaderboard` and `rail-left` / `rail-right` are mutually
exclusive by viewport. Below 1200px the rails are hidden and the leaderboard
takes over; at 1200px and above the leaderboard is hidden and the rails take
over. There is never a moment where all three are visible, and never a moment
where none is.

## Disabled state

`ADS_ENABLED` is not `true` by default. In that state:

- `AdSlot.astro` renders nothing. No element, no placeholder text, no box.
- The article page gets the same centred single column as every other page.
- No rail elements exist in the DOM.
- No network script is referenced and no external request is made.

This is asserted by the acceptance script, criterion
`layout.rails_collapse_without_ads`. The build must not reserve space for ads
that are not there. A reserved gap on a page with no ad is a layout bug that
readers see on every single page.

## The placeholder

While ads are enabled but no network is connected, each slot renders a dashed
box with the word "Ad space". It is deliberately inert. It does not pretend to
be an ad, it loads nothing, and it is not a network request. A real adapter
replaces this node and is gated on optional-script consent.

## Consent

`public/consent.js` implements a three-state optional-script consent:
`unset`, `granted`, `rejected`. The footer controls and `consent.js` are
emitted only when ads are enabled and a publisher id is set. The default
build has neither. Optional scripts are appended to `<head>` only after
consent is granted, and removing them on revoke removes the nodes, not just
the stored value.

An ad network adapter must register its script through this registry. A
network script that loads before consent is granted is a consent bug.

## Adding a network

1. Set `publisherId` in `src/config/ads.mjs` (for example `ca-pub-xxxxxxxx`).
2. Set `network` to the adapter name.
3. Put `ads.txt` in `public/` with the same publisher id. Google will not serve
   on a domain whose `ads.txt` does not list the account.
4. Rebuild with `ADS_ENABLED=true`.

That is all the wiring that exists. `AdSlot` switches from the inert
placeholder to a real `<ins class="adsbygoogle">` unit as soon as a publisher id
is present. `public/ads.js` loads the network script and pushes each slot only
after `PFNConsent` reports `granted`. Nothing is fetched before consent.

Three build states are verified:

| State | DOM | Network request |
| --- | --- | --- |
| `ADS_ENABLED` unset | no `.ad-slot` at all | none |
| `ADS_ENABLED=true`, `publisherId` null | dashed "Ad space" boxes | none |
| `ADS_ENABLED=true`, `publisherId` set | real ad units | after consent only |

## Known gaps

- No network account exists yet. `publisherId` is `null` and `network` is
  `none`. AdSense approval requires a live site with substantive content; a
  single published article is very unlikely to pass review.
- `public/ads.txt` does not exist. It cannot be written correctly before an
  account id exists.
- Each rail placement has no per-unit `adUnitId` yet. AdSense wants a distinct
  unit id per placement; add them to `placements` when the account is created.
- There is no lazy loading on the rails. A rail slot is in the DOM from page
  load, but the network script only runs after consent.
- There is no frequency cap, no blocklist, and no "no ads on this page" rule.
- The sticky rail is not tested on a physical device. The acceptance script
  measures emulated viewports only.
- The consent gate is a local banner, not a certified CMP. If the site gets
  meaningful EEA traffic, a Google-certified CMP becomes a requirement, and
  this banner does not satisfy it.
