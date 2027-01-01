/* sw.js — makes Daily Butter installable and usable without internet.
 * Version label below changes with every release so phones notice the update.
 *   - The app itself (pages, scripts) opens from the copy saved with this version, so it starts at once on any signal.
 *     A new version is downloaded in the background; the app then shows its "new version" bar, and a tap switches over.
 *   - Data (chapters, commentary, timeline, ...) is served from the phone's saved copy first and refreshed in the background.
 *   - ESV and NLT text (/api/...) is NEVER saved: the publishers do not allow it, so those versions need a connection.
 */
const VER = 'r401';
const SHELL = 'vi-shell-' + VER;
const DATA = 'vi-data';                     // chapters and pictures; survives updates; this is what "Download for offline use" fills
const CDN = ['fonts.googleapis.com', 'fonts.gstatic.com', 'unpkg.com'];
const SHELL_FILES = ['./', 'index.html', 'books.js', 'bcpick.js', 'app.js', 'settings.js', 'music.js', 'saved.js', 'profile.js', 'prayer.js', 'sync.js', 'ink.js', 'notes.js', 'notedock.js', 'study.js', 'feedback.js', 'sources.js', 'plans.js', 'search.js', 'parallels.js', 'compare.js', 'genealogy.js', 'viz.js', 'layers.js', 'rmode.js', 'margin.js', 'poetryviz.js', 'journeys.js', 'maptime.js', 'unseen.js', 'sbible.js', 'jplan.js', 'commentary.js', 'glossary.js', 'glossverse.js', 'home.js', 'split.js', 'vtrans.js', 'translations.js', 'pwa.js', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-32.png', 'images/brand/logo.png', 'images/brand/logo-dark.png', 'images/brand/logo-tour.webp', 'images/learn/learn-watercolor.webp', 'images/learn/learn-manuscript.webp', 'images/learn/learn-map.webp', 'images/learn/learn-botanical.webp',
  'data/translations/registry.json', 'data/manifest.json'];

// The old address (dailybutter.netlify.app) now forwards to dailybutter.app, but a browser that opened the app there keeps
// starting the copy it saved, so it never sees the move. On that address this worker deletes the saved copy, removes itself
// and sends each open page to the same spot on dailybutter.app. netlify.toml lets sw.js through on the old address for this.
const MOVED = self.location.hostname === 'dailybutter.netlify.app';
if (MOVED) {
  self.addEventListener('install', () => self.skipWaiting());
  self.addEventListener('activate', e => e.waitUntil((async () => {
    for (const k of await caches.keys()) await caches.delete(k);
    await self.clients.claim();
    const open = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    await self.registration.unregister();
    await Promise.all(open.map(c => { const u = new URL(c.url); return c.navigate('https://dailybutter.app' + u.pathname + u.search + u.hash).catch(() => {}); }));
  })()));
}

self.addEventListener('install', e => {
  if (MOVED) return;
  e.waitUntil((async () => {
    const c = await caches.open(SHELL);
    await Promise.all(SHELL_FILES.map(u => c.add(new Request(u, { cache: 'reload' })).catch(() => {})));
  })());
});
self.addEventListener('activate', e => {
  if (MOVED) return;
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.indexOf('vi-shell-') === 0 && k !== SHELL).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});
self.addEventListener('message', e => {
  if (e.data === 'SKIP_WAITING') self.skipWaiting();
  if (e.data === 'VERSION' && e.source) e.source.postMessage({ sw: VER });
});

const timeout = (ms) => new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms));
async function networkFirst(req, ms) {
  const c = await caches.open(SHELL);
  try {
    const res = await Promise.race([fetch(req), timeout(ms)]);
    if (res && res.ok) c.put(req, res.clone());
    return res;
  } catch (err) {
    const hit = await c.match(req, { ignoreSearch: true }) || await caches.match(req, { ignoreSearch: true });
    if (hit) return hit;
    if (req.mode === 'navigate') { const idx = await c.match('index.html') || await c.match('./'); if (idx) return idx; }
    throw err;
  }
}
// the app's own files: the copy saved for this version, so opening never waits on the network
async function shellFirst(req) {
  const c = await caches.open(SHELL);
  const hit = await c.match(req, { ignoreSearch: true });
  if (hit) return hit;
  return networkFirst(req, 4000);
}
async function freshAndStore(req) {            // a deliberate "download now" request
  const res = await fetch(req);
  if (res && res.ok) (await caches.open(DATA)).put(req, res.clone());
  return res;
}
async function staleWhileRevalidate(req) {
  // this version's own copy first (data/manifest.json is saved with the app), then the phone's saved data
  const hit = await (await caches.open(SHELL)).match(req) || await caches.match(req);
  const net = fetch(req).then(res => {
    // copy the response now: once the page has read it, it can no longer be copied (before r154 this is why data was never saved)
    if (res && (res.ok || res.type === 'opaque')) { const copy = res.clone(); caches.open(DATA).then(c => c.put(req, copy)); }
    return res;
  }).catch(() => null);
  if (hit) { net.catch(() => {}); return hit; }
  const res = await net;
  return res || Response.error();
}

// r401: painted map tiles never change (a new painting gets a new folder), so a saved tile is used as it is
const TILES = 'vi-tiles-1';
async function tileFirst(req) {
  const c = await caches.open(TILES);
  const hit = await c.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res && res.ok) c.put(req, res.clone());
  return res;
}
self.addEventListener('fetch', e => {
  if (MOVED) return;
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin) {
    const p = url.pathname;
    if (p.indexOf('/api/') === 0 || p.indexOf('/.netlify/') === 0 || p.indexOf('/__/') === 0) return;     // /__/: Firebase sign-in pages, never saved        // licensed Bible text: network only, never saved
    if (req.headers.has('range')) return;
    if (req.cache === 'reload' || req.cache === 'no-store') {
      if (/\.(json|jpg|jpeg|png|webp|svg)$/.test(p) && p.indexOf('registry.json') < 0 && p.indexOf('offline-files.json') < 0) { e.respondWith(freshAndStore(req)); }
      return;
    }
    if (p.indexOf('/tiles/') >= 0) { e.respondWith(tileFirst(req)); return; }
    if (/registry\.json$/.test(p) || /offline-files\.json$/.test(p)) { e.respondWith(networkFirst(req, 4000)); return; }   // lists that must be current
    const shell = req.mode === 'navigate' || /\.(html|js|webmanifest)$/.test(p) || /\/$/.test(p);
    e.respondWith(shell ? shellFirst(req) : staleWhileRevalidate(req));
  } else if (CDN.indexOf(url.hostname) >= 0) {
    e.respondWith(staleWhileRevalidate(req));
  }
});
