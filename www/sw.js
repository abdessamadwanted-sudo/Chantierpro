/* SiteTeam — service worker de la version ordinateur (PWA).
 * Rôle : rendre l'application installable et garder une copie de secours hors connexion.
 * Réseau d'abord : l'utilisateur reçoit toujours la dernière version publiée ; le cache ne sert qu'en l'absence de réseau.
 * N'est enregistré que dans un navigateur (jamais dans l'application Android, qui a sa propre mise à jour OTA). */
const CACHE = 'siteteam-pc-v1';
self.addEventListener('install', e => { self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin) return; // Firebase, Google, etc. : jamais interceptés
  e.respondWith(fetch(r).then(res => { if (res && res.ok) { const c = res.clone(); caches.open(CACHE).then(ca => ca.put(r, c)).catch(() => {}); } return res; })
    .catch(() => caches.match(r).then(m => m || caches.match('./index.html'))));
});
