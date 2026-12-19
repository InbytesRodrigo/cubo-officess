(function () {
  "use strict";

  var CONSENT_KEY = "cubo_consent_v1";
  var dataLayer = (window.dataLayer = window.dataLayer || []);
  function gtag() {
    dataLayer.push(arguments);
  }
  window.gtag = window.gtag || gtag;

  gtag("consent", "default", {
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
    analytics_storage: "denied",
    functionality_storage: "granted",
    security_storage: "granted",
    wait_for_update: 500,
  });

  function readConsent() {
    try {
      return localStorage.getItem(CONSENT_KEY);
    } catch (e) {
      return null;
    }
  }

  function writeConsent(value) {
    try {
      localStorage.setItem(CONSENT_KEY, value);
    } catch (e) {
      /* armazenamento indisponível: a escolha vale só para esta página */
    }
  }

  function showBanner(show) {
    var banner = document.getElementById("consent");
    if (!banner) return;
    banner.hidden = !show;
    document.body.classList.toggle("consent-open", show);
  }

  function setConsent(value, persist) {
    var granted = value === "all";
    gtag("consent", "update", {
      ad_storage: granted ? "granted" : "denied",
      ad_user_data: granted ? "granted" : "denied",
      ad_personalization: granted ? "granted" : "denied",
      analytics_storage: granted ? "granted" : "denied",
    });
    if (persist !== false) writeConsent(value);
    showBanner(false);
  }

  window.cuboConsent = {
    get: readConsent,
    set: setConsent,
    open: function () {
      showBanner(true);
    },
  };

  window.cuboTrack = function (name, params, pixelEvent) {
    var payload = params || {};
    try {
      gtag("event", name, payload);
    } catch (e) {
      /* ignora */
    }
    dataLayer.push(Object.assign({ event: name }, payload));
    if (pixelEvent && typeof window.fbq === "function") {
      try {
        window.fbq("track", pixelEvent, payload);
      } catch (e) {
        /* ignora */
      }
    }
  };

  var hasTracking = false;

  function loadGTM(id) {
    dataLayer.push({ "gtm.start": new Date().getTime(), event: "gtm.js" });
    var script = document.createElement("script");
    script.async = true;
    script.src = "https://www.googletagmanager.com/gtm.js?id=" + encodeURIComponent(id);
    document.head.appendChild(script);
  }

  function loadGA4(id) {
    var script = document.createElement("script");
    script.async = true;
    script.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(id);
    document.head.appendChild(script);
    gtag("js", new Date());
    gtag("config", id, { send_page_view: true });
  }

  function loadPixel(id) {
    if (window.fbq) return;
    var fbq = (window.fbq = function () {
      if (fbq.callMethod) fbq.callMethod.apply(fbq, arguments);
      else fbq.queue.push(arguments);
    });
    if (!window._fbq) window._fbq = fbq;
    fbq.push = fbq;
    fbq.loaded = true;
    fbq.version = "2.0";
    fbq.queue = [];
    var script = document.createElement("script");
    script.async = true;
    script.src = "https://connect.facebook.net/en_US/fbevents.js";
    document.head.appendChild(script);
    fbq("init", id);
    fbq("track", "PageView");
  }

  function addVerification(code) {
    var meta = document.createElement("meta");
    meta.name = "google-site-verification";
    meta.content = code;
    document.head.appendChild(meta);
  }

  function initBanner() {
    document.querySelectorAll("[data-consent]").forEach(function (button) {
      button.addEventListener("click", function () {
        setConsent(button.getAttribute("data-consent"));
      });
    });
    document.querySelectorAll("[data-consent-open]").forEach(function (button) {
      button.addEventListener("click", function () {
        if (hasTracking) showBanner(true);
      });
    });
    var stored = readConsent();
    if (hasTracking && stored !== "all" && stored !== "essential") showBanner(true);
  }

  fetch("/api/config", { headers: { Accept: "application/json" } })
    .then(function (response) {
      return response.ok ? response.json() : null;
    })
    .then(function (cfg) {
      var tracking = (cfg && cfg.tracking) || {};
      if (tracking.gtm) {
        hasTracking = true;
        loadGTM(tracking.gtm);
      }
      if (tracking.ga4 && !tracking.gtm) {
        hasTracking = true;
        loadGA4(tracking.ga4);
      }
      if (tracking.pixel) {
        hasTracking = true;
        loadPixel(tracking.pixel);
      }
      if (tracking.gsc) addVerification(tracking.gsc);
      if (readConsent() === "all") setConsent("all", false);
    })
    .catch(function () {
      /* sem configuração de rastreamento: segue sem tags */
    })
    .then(initBanner);
})();
