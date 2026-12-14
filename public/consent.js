(function () {
  var KEY = "consent.v1";
  var REGISTRY = [];
  var ADS = [];
  var ADS_STARTED = false;

  function read() {
    try {
      return localStorage.getItem(KEY);
    } catch (error) {
      return null;
    }
  }

  function write(value) {
    try {
      localStorage.setItem(KEY, value);
    } catch (error) {
      /* storage can be blocked; the session still behaves as "unset" */
    }
  }

  function show() {
    var el = document.querySelector("[data-consent-state]");
    if (el) el.textContent = read() || "not chosen";
    var granted = read() === "granted";
    document.querySelectorAll("[data-consent]").forEach(function (button) {
      var action = button.getAttribute("data-consent");
      if (action === "grant") button.disabled = granted;
      if (action === "reject") button.disabled = read() === "rejected";
    });
  }

  function loadScripts() {
    REGISTRY.forEach(function (src) {
      if (document.querySelector('script[data-optional-src="' + src + '"]')) return;
      var script = document.createElement("script");
      script.src = src;
      script.async = true;
      script.dataset.optional = "true";
      script.dataset.optionalSrc = src;
      document.head.appendChild(script);
    });
  }

  // Ads only start after consent is granted. The ad script is never fetched
  // on a page where the reader has not agreed to optional scripts.
  function startAds() {
    if (ADS_STARTED) return;
    if (read() !== "granted") return;
    if (!window.PFNAds || typeof window.PFNAds.init !== "function") return;
    ADS_STARTED = true;
    window.PFNAds.init(ADS);
  }

  function clearOptional() {
    document.querySelectorAll("script[data-optional]").forEach(function (node) {
      node.remove();
    });
    ADS_STARTED = false;
  }

  function grant() {
    write("granted");
    loadScripts();
    startAds();
    show();
  }

  function reject() {
    write("rejected");
    clearOptional();
    show();
  }

  document.addEventListener("click", function (event) {
    var button = event.target.closest("[data-consent]");
    if (!button) return;
    var action = button.getAttribute("data-consent");
    if (action === "reject") reject();
    if (action === "grant") grant();
    if (action === "revoke") reject();
  });

  window.PFNConsent = {
    read: read,
    grant: grant,
    reject: reject,
    registrySize: function () {
      return REGISTRY.length;
    },
    // Called by the ad adapter at load time. Each entry describes one slot
    // that is allowed to render once consent exists.
    registerAd: function (entry) {
      ADS.push(entry);
      if (read() === "granted") startAds();
    },
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", show);
  else show();
})();
