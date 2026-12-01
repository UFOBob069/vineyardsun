import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const runtime = fs.readFileSync(new URL('../public/google-measurement.js', import.meta.url), 'utf8');
const exported = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync(new URL('../app/lib/google-purchase.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { exports: exported });
const session = { livemode: true, status: 'complete', payment_status: 'paid', currency: 'usd', amount_total: 3149, total_details: { amount_shipping: 595, amount_tax: 255 }, customer_email: 'private@example.com' };
const items = [{ item_id: 'product-1', item_name: 'Product', price: 22.99, quantity: 1 }];
const purchase = exported.googlePurchase(session, 'opaque-order-reference', items);

test('purchase uses settled revenue excluding tax and shipping without customer information', () => {
  assert.equal(purchase.value, 22.99);
  assert.equal(purchase.shipping, 5.95);
  assert.equal(purchase.tax, 2.55);
  assert.equal(purchase.currency, 'USD');
  assert.equal(purchase.customer_email, undefined);
  assert.equal(purchase.transaction_id, 'opaque-order-reference');
});
test('test, unpaid, incomplete and invalid orders cannot count as purchases', () => {
  for (const changes of [{ livemode: false }, { payment_status: 'unpaid' }, { status: 'open' }, { amount_total: null }, { amount_total: -1 }, { currency: null }]) {
    assert.equal(exported.googlePurchase({ ...session, ...changes }, 'test', items), null);
  }
  assert.equal(exported.googlePurchase(session, 'test', []), null);
});
function browser({ consent, hostname = 'shop.example', dnt, gpc, storage = new Map() } = {}) {
  if (consent) storage.set('store-google-measurement-v1', consent);
  const listeners = {}, tags = [];
  const window = { merchantPurchases: [purchase], addEventListener: (name, cb) => { listeners[name] = cb; } };
  const localStorage = { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) };
  const document = { currentScript: { dataset: { container: 'GTM-TEST', destination: 'MC-TEST', hosts: 'shop.example' } }, referrer: 'https://shop.example/checkout?email=private@example.com', getElementById: id => tags.find(tag => tag.id === id), createElement: () => ({}), head: { appendChild: tag => tags.push(tag) } };
  vm.runInNewContext(runtime, { window, document, localStorage, navigator: { doNotTrack: dnt, globalPrivacyControl: gpc }, location: { hostname, pathname: '/success', href: 'https://shop.example/success?session_id=cs_live_secret&srsltid=attribution' }, URL, URLSearchParams, Date, Set, encodeURIComponent });
  return { window, tags, storage, listeners };
}
test('Google is not loaded without consent, on preview sites, or with privacy signals', () => {
  for (const options of [{}, { consent: 'denied' }, { consent: 'granted', hostname: 'localhost' }, { consent: 'granted', hostname: 'preview.vercel.app' }, { consent: 'granted', dnt: '1' }, { consent: 'granted', gpc: true }]) assert.equal(browser(options).tags.length, 0);
});
test('consent queues a purchase once, preserves attribution, and removes private query parameters', () => {
  const b = browser();
  b.storage.set('store-google-measurement-v1', 'granted'); b.listeners['store-measurement-consent']();
  assert.equal(b.tags.length, 1);
  assert.equal(b.tags[0].src, 'https://www.googletagmanager.com/gtm.js?id=GTM-TEST');
  b.tags[0].onload(); b.listeners['store-measurement-purchase']();
  const events = b.window.dataLayer.filter(event => event[0] === 'event');
  assert.equal(events.length, 1);
  assert.equal(events[0][2].send_to, 'MC-TEST');
  const page = b.window.dataLayer.find(event => event[0] === 'set')[1];
  assert.equal(page.page_location, 'https://shop.example/success?srsltid=attribution');
  assert.equal(page.page_referrer, 'https://shop.example/checkout');
  events[0][2].event_callback();
  const reload = browser({ storage: b.storage }); reload.tags[0].onload();
  assert.equal(reload.window.dataLayer.filter(event => event[0] === 'event').length, 0);
  b.storage.set('store-google-measurement-v1', 'denied'); b.listeners['store-measurement-consent']();
  b.window.merchantPurchases.push({ ...purchase, transaction_id: 'another-order' }); b.listeners['store-measurement-purchase']();
  assert.equal(b.window.dataLayer.filter(event => event[0] === 'event').length, 1);
});

