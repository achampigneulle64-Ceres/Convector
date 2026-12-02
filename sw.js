// Convector – service worker (02/12/2026)
// Rôle : faire fonctionner Convector hors ligne et proposer les nouvelles versions.
// Il ne touche jamais aux données (IndexedDB) : seule l'application est mise en cache.
// Mise à jour : déposer le nouvel index.html suffit. À chaque ouverture en ligne, la page
// est comparée à celle du cache ; si elle a changé, la nouvelle est gardée et un bandeau
// propose « Mettre à jour maintenant ». Modifier ce fichier n'est utile que si sw.js lui-même change.
const CACHE = 'convector-app';
const FICHIERS = ['index.html', 'manifest.webmanifest', 'icone-180.png', 'icone-192.png', 'icone-512.png'];
const url = f => new URL(f, self.registration.scope).href;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FICHIERS.map(f => new Request(url(f), { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('convector') && n !== CACHE).map(n => caches.delete(n)))).then(() => self.clients.claim()));
});

// Télécharge la page en ligne ; si elle diffère de celle du cache, la remplace et prévient les onglets.
async function verifier(client) {
  const cache = await caches.open(CACHE), cle = url('index.html');
  let neuf;
  try { neuf = await fetch(cle, { cache: 'no-store' }); } catch (e) { if (client) client.postMessage({ type: 'hors-ligne' }); return; }
  if (!neuf.ok) { if (client) client.postMessage({ type: 'hors-ligne' }); return; }
  const ancien = await cache.match(cle);
  const [a, b] = await Promise.all([ancien ? ancien.text() : '', neuf.clone().text()]);
  if (a === b) { if (client) client.postMessage({ type: 'a-jour' }); return; }
  await cache.put(cle, neuf);
  if (!ancien) return; // premier enregistrement : rien à proposer
  const onglets = await self.clients.matchAll({ type: 'window' });
  onglets.forEach(o => o.postMessage({ type: 'nouvelle-version' }));
}

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== self.location.origin) return;
  if (r.mode === 'navigate') {
    // Page : réponse immédiate depuis le cache (hors ligne possible). La page demande ensuite la vérification.
    e.respondWith(caches.open(CACHE).then(c => c.match(url('index.html'))).then(p => p || fetch(r)));
    return;
  }
  e.respondWith(caches.match(r).then(p => p || fetch(r)));
});

self.addEventListener('message', e => {
  if (e.data && e.data.type === 'verifier') e.waitUntil(verifier(e.source));
});
