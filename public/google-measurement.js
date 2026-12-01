/* Optional Google Merchant Center measurement. No Google requests before consent. */
(() => {
  const script = document.currentScript;
  const container = script?.dataset.container;
  const destination = script?.dataset.destination;
  if (!container || !destination || !script.dataset.hosts.split(',').includes(location.hostname) || location.pathname.startsWith('/admin')) return;
  const consentKey = 'store-google-measurement-v1';
  const sent = new Set();
  let loaded = false;
  let active = false;
  function permitted() {
    if (navigator.doNotTrack === '1' || navigator.globalPrivacyControl) return false;
    try { return localStorage.getItem(consentKey) === 'granted'; } catch { return false; }
  }
  function safeUrl(value) {
    try {
      const url = new URL(value);
      const filtered = new URLSearchParams();
      for (const key of ['srsltid', 'gclid', 'gbraid', 'wbraid', 'gad_source', 'utm_source', 'utm_medium', 'utm_campaign']) {
        if (url.searchParams.has(key)) filtered.set(key, url.searchParams.get(key));
      }
      url.search = filtered.toString(); url.hash = '';
      return url.href;
    } catch { return ''; }
  }
  function trackPurchases() {
    if (!loaded || !active || !permitted()) return;
    for (const purchase of window.merchantPurchases || []) {
      if (!purchase?.transaction_id || sent.has(purchase.transaction_id)) continue;
      const key = 'store-purchase-sent:' + destination + ':' + purchase.transaction_id;
      try { if (localStorage.getItem(key)) continue; } catch { /* Google's transaction ID also deduplicates. */ }
      sent.add(purchase.transaction_id);
      window.gtag('event', 'purchase', { ...purchase, send_to: destination, event_callback: () => {
        try { localStorage.setItem(key, '1'); } catch { /* Memory deduplication remains available. */ }
      } });
    }
  }
  function updateConsent() {
    active = permitted();
    if (!active) {
      if (window.gtag) window.gtag('consent', 'update', { analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
      return;
    }
    if (!window.gtag) {
      window.dataLayer = window.dataLayer || [];
      window.gtag = function () { window.dataLayer.push(arguments); };
      window.gtag('consent', 'default', { analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
      window.gtag('set', { page_location: safeUrl(location.href), page_referrer: safeUrl(document.referrer), allow_google_signals: false, allow_ad_personalization_signals: false });
    }
    window.gtag('consent', 'update', { analytics_storage: 'granted', ad_storage: 'granted', ad_user_data: 'denied', ad_personalization: 'denied' });
    if (!document.getElementById('merchant-google-tag')) {
      window.gtag('js', new Date());
      const tag = document.createElement('script');
      tag.id = 'merchant-google-tag'; tag.async = true;
      tag.src = 'https://www.googletagmanager.com/gtm.js?id=' + encodeURIComponent(container);
      tag.onload = () => { loaded = true; trackPurchases(); };
      tag.onerror = () => { tag.remove(); };
      document.head.appendChild(tag);
    }
    trackPurchases();
  }
  window.addEventListener('store-measurement-consent', updateConsent);
  window.addEventListener('storage', updateConsent);
  window.addEventListener('store-measurement-purchase', trackPurchases);
  updateConsent();
})();
