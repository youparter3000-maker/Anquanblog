// Ad slots.
//
// `enabled` is driven by ADS_ENABLED=true. While it is false, AdSlot renders
// nothing at all: no reserved box, no placeholder text, no layout gap.
//
// Placements are declared here, not in CSS. Each placement carries the
// min/max size the network needs and which column it belongs to.
// See docs/ads.md for the layout contract.

export const adsConfig = {
  enabled: process.env.ADS_ENABLED === "true",

  // Set this to the network account id (e.g. ca-pub-xxxxxxxx) before enabling.
  publisherId: null,

  // Network adapter. "none" keeps the inert placeholder box. A real adapter
  // is added later together with the network script and consent gating.
  network: "none",

  placements: {
    // In-article, directly after the lede. Horizontal / rectangle.
    "article-after-lede": {
      side: "inline",
      desktopMinPx: 280,
      mobileMinPx: 160,
      maxWidthPx: 336,
    },

    // Left rail. 160x600 / 300x600 skyscraper is the usual fill.
    "rail-left": {
      side: "left",
      desktopMinPx: 600,
      mobileMinPx: 160,
      maxWidthPx: 300,
    },

    // Right rail. Same family as the left rail.
    "rail-right": {
      side: "right",
      desktopMinPx: 600,
      mobileMinPx: 160,
      maxWidthPx: 300,
    },

    // Narrow viewport, above the article body, while the rails are hidden.
    "inline-mobile-leaderboard": {
      side: "inline",
      desktopMinPx: 90,
      mobileMinPx: 90,
      maxWidthPx: 728,
    },
  },
};
