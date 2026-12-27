// Damit die App auch ohne Internet aufgeht: App-Dateien und YouTube-Vorschaubilder liegen auf dem Handy.
const APP = 'app-1', BILD = 'vorschau-1', TEILE = ['./', 'abgleich.js', 'wolke.js', 'manifest.webmanifest', 'symbol-192.png', 'symbol-512.png', 'fonts/sora.woff2', 'fonts/sora-ext.woff2', 'fonts/literata.woff2', 'fonts/literata-ext.woff2'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(APP).then(c => c.addAll(TEILE.map(t => new Request(t, {cache: 'reload'}))))); });
self.addEventListener('activate', e => e.waitUntil((async () => { for (const k of await caches.keys()) if ((k.startsWith('app-') || k.startsWith('vorschau-')) && ![APP, BILD].includes(k)) await caches.delete(k); await clients.claim(); })()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET') return;
  if (u.hostname === 'i.ytimg.com') return e.respondWith((async () => { const c = await caches.open(BILD), da = await c.match(e.request); if (da) return da; const r = await fetch(e.request); if (r.ok || r.type === 'opaque') c.put(e.request, r.clone()); return r; })());
  if (u.origin !== location.origin || !u.href.startsWith(registration.scope)) return;
  // Neueste Fassung aus dem Netz, ohne Netz (oder nach 4 Sekunden) die gespeicherte
  e.respondWith((async () => {
    const c = await caches.open(APP), key = e.request.mode === 'navigate' ? './' : e.request, da = await c.match(key, {ignoreSearch: true});
    const netz = fetch(e.request, {cache: 'no-cache'}).then(r => { if (r.ok) c.put(key, r.clone()); return r; });
    if (!da) return netz; netz.catch(() => {});
    return Promise.race([netz.catch(() => da), new Promise(ok => setTimeout(() => ok(da), 4000))]);
  })());
});
