// Garde la dernière version de l'appli, pour qu'elle s'ouvre aussi sans réseau.
// Le réseau passe en premier : une mise à jour est visible dès l'ouverture suivante.
const CACHE = 'twingo-tacho';
const APP_FILES = ['./', './manifest.webmanifest', './icon-192.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(APP_FILES)));
});

self.addEventListener('fetch', (event) => {
  const { origin, pathname } = new URL(event.request.url);
  const isOwnFile = origin === self.location.origin;
  // Un programme de l'ESP32 et son catalogue vont ensemble : pas de copie qui vieillit.
  const isProgram = pathname.includes('/programmes/');
  if (event.request.method !== 'GET' || !isOwnFile || isProgram) return;
  event.respondWith(fetchThenRemember(event.request));
});

async function fetchThenRemember(request) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    if (response.ok) await cache.put(request, response.clone());
    return response;
  } catch (error) {
    const remembered = await cache.match(request);
    if (remembered) return remembered;
    throw error;
  }
}
