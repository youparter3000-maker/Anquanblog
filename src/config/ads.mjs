export const adsConfig = {
  enabled: process.env.ADS_ENABLED === "true",
  // Set both IDs after the site and its display ad unit are ready in AdSense.
  publisherId: null,
  adUnitId: null,
};

export const adsLive = adsConfig.enabled && Boolean(adsConfig.publisherId && adsConfig.adUnitId);
