// Bewaart de app op je telefoon, zodat hij ook start zonder bereik.
//
// Eerst het netwerk, dan de kopie: na een update zie je dus meteen de nieuwe
// versie. Is het bereik er wel maar traag, dan wachten we niet langer dan drie
// tellen. Alles onder /api/ blijft van de app zelf; dat komt hier nooit in.
const KOPIE = 'wisselschema-1';
const GEDULD = 3000;

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(KOPIE).then((c) => c.addAll(['./', 'manifest.json'])));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((alle) => Promise.all(alle.filter((k) => k.startsWith('wisselschema-') && k !== KOPIE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || e.request.mode !== 'navigate') return;
  const pad = new URL(e.request.url).pathname;
  const thuis = new URL('./', self.registration.scope).pathname;
  if (pad !== thuis && pad !== `${thuis}index.html`) return;

  const vers = fetch(e.request).then(async (r) => {
    // Alleen de app zelf bewaren, niet een foutpagina of een inlogscherm ervoor.
    if (r.ok && !r.redirected) await (await caches.open(KOPIE)).put('./', r.clone());
    return r;
  });
  e.waitUntil(vers.catch(() => {}));
  e.respondWith((async () => {
    const kopie = await caches.match('./');
    if (!kopie) return vers;
    const traag = new Promise((klaar) => setTimeout(() => klaar(kopie), GEDULD));
    return Promise.race([vers.then((r) => (r.status >= 500 ? kopie : r)).catch(() => kopie), traag]);
  })());
});
