'use client';

import Script from 'next/script';
import { useEffect, useState, useSyncExternalStore } from 'react';
import type { GooglePurchase } from '../lib/google-purchase';

const consentKey = 'store-google-measurement-v1';
const consentEvent = 'store-measurement-consent';
const hosts = ['vineyardsun.com', 'www.vineyardsun.com'];

function subscribe(callback: () => void) {
  window.addEventListener(consentEvent, callback);
  window.addEventListener('storage', callback);
  return () => { window.removeEventListener(consentEvent, callback); window.removeEventListener('storage', callback); };
}
function choice() {
  if (!hosts.includes(location.hostname) || navigator.doNotTrack === '1' || (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl) return 'blocked';
  try { return localStorage.getItem(consentKey) || 'pending'; } catch { return 'pending'; }
}

export function GoogleMeasurement() {
  const consent = useSyncExternalStore(subscribe, choice, () => 'loading');
  const [editing, setEditing] = useState(false);
  function choose(value: 'granted' | 'denied') {
    try { localStorage.setItem(consentKey, value); } catch { /* Continue shopping without optional storage. */ }
    window.dispatchEvent(new Event(consentEvent));
    setEditing(false);
  }
  return <>
    <Script src="/google-measurement.js" strategy="afterInteractive" data-container="GTM-TNVJ343T" data-destination="MC-CS00DH0R5G" data-hosts={hosts.join(',')} />
    {consent !== 'loading' && consent !== 'blocked' && (consent === 'pending' || editing ?
      <section className="measurement-choice" aria-label="Optional measurement cookies"><p>Allow Google measurement cookies to help us understand which visits lead to purchases? Your choice won’t affect checkout. <a href="/privacy">Privacy details</a></p><div><button onClick={() => choose('granted')}>Allow</button><button onClick={() => choose('denied')}>Decline</button></div></section> :
      <button className="measurement-settings" onClick={() => setEditing(true)}>Cookie choices</button>)}
  </>;
}

export function GooglePurchaseEvent({ purchase }: { purchase: GooglePurchase | null }) {
  useEffect(() => {
    if (!purchase) return;
    const target = window as Window & { merchantPurchases?: GooglePurchase[] };
    (target.merchantPurchases ??= []).push(purchase);
    window.dispatchEvent(new Event('store-measurement-purchase'));
  }, [purchase]);
  return null;
}

