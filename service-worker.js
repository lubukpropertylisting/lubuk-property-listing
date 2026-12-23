/* Diamond Team PWA service worker */
const VERSION = 'dt-v2.0.17';
const SHELL = ['/', '/app.html', '/css/styles.css?v=2.0.16', '/js/config.js?v=2.0.16', '/js/core.js?v=2.0.16', '/js/export.js?v=2.0.16', '/js/data.js?v=2.0.16',
  '/js/inventory.js?v=2.0.16', '/js/calculators.js?v=2.0.16', '/js/work.js?v=2.0.16', '/js/app.js?v=2.0.16', '/manifest.webmanifest',
  '/icons/icon-192.png', '/icons/icon-512.png', '/icons/apple-touch-icon.png', '/icons/favicon-32.png', '/assets/logo-600.jpg'];

self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Never cache Supabase API, auth, storage or realtime traffic.
  if (url.hostname.endsWith('.supabase.co') || url.hostname.endsWith('.supabase.in')) return;
  // Pages: network first so new deployments show up immediately, cache as offline fallback.
  if (req.mode === 'navigate') {
    // Short-link pages (/s/<code>) carry one agent's details, so they are never stored as the offline page.
    e.respondWith(fetch(req).then(r => { if (!url.pathname.startsWith('/s/')) { const copy = r.clone(); caches.open(VERSION).then(c => c.put('/', copy)); } return r; })
      .catch(() => caches.match('/')));
    return;
  }
  // Own static files, CDN libraries and fonts: stale-while-revalidate.
  const cacheable = url.origin === location.origin || /(^|\.)(jsdelivr\.net|googleapis\.com|gstatic\.com)$/.test(url.hostname);
  if (!cacheable) return;
  e.respondWith(caches.open(VERSION).then(async c => {
    const hit = await c.match(req);
    const net = fetch(req).then(r => { if (r.ok || r.type === 'opaque') c.put(req, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  }));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const target = (e.notification.data && e.notification.data.url) || '/#/reminders';
    for (const c of list) { if ('focus' in c) { c.navigate(target); return c.focus(); } }
    return self.clients.openWindow(target);
  }));
});
