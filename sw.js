// Dead Line — service worker: rende l'app installabile e veloce da riaprire.
// Cambia VERSIONE ogni volta che pubblichi modifiche, così i telefoni scaricano i file nuovi.
const VERSIONE = 'dl-v6';
const FILE = [
  './', './index.html', './style.css', './manifest.webmanifest',
  './js/app.js', './js/host.js', './js/net.js', './js/data.js', './js/audio.js', './js/config.js', './js/mqtt.js', './js/stanza.js', './lib/three.min.js',
  './lib/peerjs.min.js', './lib/qrcode.js',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSIONE).then((c) => c.addAll(FILE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSIONE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

// Prima la rete (così vedi sempre l'ultima versione), la cache solo se sei offline.
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request).then((r) => {
      if (r.ok) { const copia = r.clone(); caches.open(VERSIONE).then((c) => c.put(e.request, copia)); }
      return r;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
