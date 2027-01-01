// Primero la red, para tener siempre la última versión; sin señal, la copia guardada.
const CACHE = 'buhorro-16';
const SHELL = ['./', 'manifest.webmanifest', 'css/app.css', 'css/monedas.css', 'img/icono.svg', 'vendor/supabase.js', 'data/cotizaciones.json', 'data/precios.json', 'data/indices.json',
  ...['config', 'format', 'motion', 'brand', 'categories', 'store', 'remote', 'rates', 'credits', 'rent', 'tools', 'cards', 'invest', 'market', 'live', 'map', 'goals', 'answers', 'mango', 'demo', 'app', 'glass'].map(f => 'js/' + f + '.js')];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => Promise.all(SHELL.map(u => c.add(new Request(u, { cache: 'reload' })).catch(() => {}))))); });
self.addEventListener('activate', e => e.waitUntil((async () => {
  const old = (await caches.keys()).filter(k => k.startsWith('buhorro-') && k !== CACHE);
  await Promise.all(old.map(k => caches.delete(k)));
  await self.clients.claim();
  // hasta la 12 la página no sabía recargarse sola cuando había una versión nueva
  if (old.some(k => +k.slice(8) < 13)) for (const w of await self.clients.matchAll({ type: 'window' })) w.navigate(w.url).catch(() => {});
})()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), mine = u.origin === location.origin, font = /^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname);
  if (e.request.method !== 'GET' || !(mine || font)) return; // los datos de la persona nunca pasan por esta copia
  e.respondWith((async () => {
    const c = await caches.open(CACHE), old = await c.match(e.request, { ignoreSearch: mine });
    if (font && old) return old;
    // GitHub Pages deja usar archivos de hasta 10 minutos atrás: 'no-cache' pregunta siempre si cambiaron
    const net = fetch(e.request, mine ? { cache: 'no-cache' } : {}).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; });
    if (!old) return net;
    return Promise.race([net.catch(() => old), new Promise(r => setTimeout(r, 3000, old))]);
  })());
});
