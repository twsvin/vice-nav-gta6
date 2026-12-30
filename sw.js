const CACHE_NAME = 'vice-nav-vi-v2.1.1';
const SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './styles.css',
  './hk-cctv.js',
  './icons.js',
  './api.js',
  './app.js',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return; // Always live-fetch Google Maps, Places, Routes, CCTV
  event.respondWith(
    fetch(event.request).catch(() => caches.match(event.request))
  );
});
