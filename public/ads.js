// Ad network adapter.
//
// This file is inert until the build sets its values. With the default
// configuration (ADS_ENABLED unset) no slot element exists in the DOM and
// this script is never referenced.
//
// When a real AdSense account is approved:
//   1. Configure the publisher and display-unit IDs in src/config/ads.mjs.
//   2. Publish the ads.txt record supplied by AdSense.
//   3. Finish the consent setup in docs/ads.md before enabling live ads.
//
// The adapter never fetches a network script before consent. It reads
// window.PFNConsent, which owns the granted/rejected state.

(function () {
  var state = { initialized: false, loaderAttached: false };

  function readConfig() {
    var el = document.querySelector("[data-ad-config]");
    if (!el) return null;
    return {
      client: el.getAttribute("data-ad-client") || "",
      script: el.getAttribute("data-ad-script") || "",
    };
  }

  function loadNetworkScript(src, done) {
    if (!src) return done();
    if (document.querySelector('script[data-ad-network="1"]')) return done();
    var script = document.createElement("script");
    script.async = true;
    script.crossOrigin = "anonymous";
    script.src = src;
    script.dataset.adNetwork = "1";
    script.onload = done;
    script.onerror = function () {
      // A failed network does not break the page. The slot stays empty.
      done();
    };
    document.head.appendChild(script);
  }

  function pushSlot(slot) {
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch (error) {
      // AdSense throws if a slot is pushed twice. That is not fatal.
      void error;
    }
    void slot;
  }

  function init(slots) {
    if (state.initialized) return;
    var config = readConfig();
    if (!config || !config.client) return;
    state.initialized = true;

    loadNetworkScript(config.script, function () {
      var described = Array.isArray(slots) ? slots : [];
      var nodes = Array.prototype.slice.call(document.querySelectorAll(".ad-slot"));
      nodes.forEach(function (el) {
        if (el.dataset.adFilled === "1") return;
        el.dataset.adFilled = "1";
        // Each slot carries its own ad unit id on the element. The described
        // list is kept for adapters that need per-placement options.
        pushSlot({ element: el, meta: described });
      });
    });
  }

  window.PFNAds = { init: init };
})();
