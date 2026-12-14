/* Évolud · ERBM – cache hors ligne · conçu et développé par Saïd OUFQIR
   Réseau d'abord (mise à jour immédiate), cache si pas de réseau. Changer C à chaque mise en ligne n'est pas nécessaire. */
const C = 'erbm-v7';   // 2026.12.5 : + amiante-taches.js, historique.js, journee.js – fait par Saïd
// erbm-v6   // 2026.12.4 : + vue3d.js (Cité en 3D) – fait par Saïd
// erbm-v5   // 2026.12.3 : + suivi-planning.js, ubikey-auto.js – fait par Saïd
// erbm-v4   // 2026.12.2 : + realise.js (Réalisé jour par jour) – fait par Saïd
// erbm-v3   // 2026.12.1 : + dtu.js (Réponse DTU) et dalux-auto.js (Dalux → ERBM) – fait par Saïd
const FILES = ['./', 'index.html', 'manifest.json', 'icon-192.png', 'icon-512.png', 'dtu.js', 'dalux-auto.js', 'realise.js', 'suivi-planning.js', 'ubikey-auto.js', 'vue3d.js', 'amiante-taches.js', 'historique.js', 'journee.js'];
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => Promise.allSettled(FILES.map(f => c.add(f)))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  const local = u.origin === location.origin, lib = /cdnjs\.cloudflare\.com|fonts\.(googleapis|gstatic)\.com/.test(u.host);
  if (!local && !lib) return;   // serveur Google (synchro) et photos Drive : jamais mis en cache
  e.respondWith(fetch(e.request, local ? { cache: 'no-cache' } : undefined).then(r => {
    if (r.ok && !r.redirected) { const cp = r.clone(); caches.open(C).then(c => c.put(e.request, cp)); }
    return r;
  }).catch(() => caches.match(e.request).then(r => r || (e.request.mode === 'navigate' ? caches.match('index.html') : Response.error()))));
});
