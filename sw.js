// Keeps the app and the course maps on the phone, so it opens and works with no signal. Satellite pictures you have seen are kept too.
const V = 'road10-4', SHELL = ['./', 'index.html', 'style.css', 'manifest.webmanifest', ...['courses', 'geo', 'map', 'green', 'stats', 'caddie', 'talk', 'store', 'share', 'brain', 'swing', 'tracer', 'app'].map(f => `js/${f}.js`), ...['400', '500', '600', '700'].map(w => `fonts/barlow-${w}.woff2`), 'fonts/barlow-condensed-600.woff2', 'fonts/barlow-condensed-700.woff2', 'icons/icon-180.png', 'icons/icon-192.png', ...['winston-lake', 'sapona', 'reynolds-park', 'talamore', 'cedarbrook'].flatMap(m => [`maps/${m}.jpg`, `maps/${m}.dem`])], PICS = 'road10-pictures';
addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(SHELL.map(u => new Request(u, {cache:'reload'})))).then(() => skipWaiting())));
addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V && x !== PICS).map(x => caches.delete(x)))).then(() => clients.claim())));
const trim = async c => { const k = await c.keys(); for (const x of k.slice(0, Math.max(0, k.length - 160))) await c.delete(x); };
addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET') return;
  if (/nconemap\.gov|nationalmap\.gov/.test(u.hostname)) { e.respondWith(caches.open(PICS).then(async c => { const hit = await c.match(e.request.url); if (hit) return hit; const r = await fetch(e.request); if (r.ok || r.type === 'opaque') { c.put(e.request.url, r.clone()).then(() => trim(c)).catch(() => {}); } return r; })); return; }
  if (u.origin !== location.origin) return;                                                        // weather and the AI always go to the network
  e.respondWith(caches.match(e.request, {ignoreSearch:true}).then(hit => { const net = fetch(e.request).then(r => { if (r.ok) { const k = r.clone(); caches.open(V).then(c => c.put(e.request, k)); } return r; }); if (hit) { net.catch(() => {}); return hit; } return net.catch(() => e.request.mode === 'navigate' ? caches.match('index.html') : Response.error()); }));
});
