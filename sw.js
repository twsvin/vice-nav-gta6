const CACHE_NAME = 'vice-nav-vi-v2.5.7';
const SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './styles.css?v=2.5.7',
  './hk-cctv.js?v=2.5.7',
  './icons.js?v=2.5.7',
  './api.js?v=2.5.7',
  './app.js?v=2.5.7',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/blips/main_story.png',
  './icons/blips/optional_story.png',
  './icons/blips/side_errand.png',
  './icons/blips/transit_cab.png',
  './icons/blips/hospital.png',
  './icons/blips/mod_shop.png',
  './icons/blips/gas_station.png',
  './icons/blips/sinopec_station.png',
  './icons/blips/barbershop.png',
  './icons/blips/clothing_retail.png',
  './icons/blips/food_diner.png',
  './icons/blips/nightlife_club.png',
  './icons/blips/ammu_nation.png',
  './icons/blips/police_vcpd.png',
  './icons/blips/safehouse.png',
  './icons/blips/collectible.png',
  './icons/blips/custom_waypoint.png?v=2.5.6',
  './icons/blips/cctv.png',
  './icons/blips/haz_police.png',
  './icons/blips/haz_jam.png',
  './icons/blips/haz_roadworks.png',
  './icons/blips/haz_accident.png',
  './icons/blips/search.png',
  './icons/blips/garage.png'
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
  if (
    url.pathname.endsWith('/version.json') ||
    url.pathname.endsWith('/install.html') ||
    url.pathname.endsWith('/') ||
    url.pathname.endsWith('/index.html') ||
    url.pathname.endsWith('.js') ||
    url.pathname.endsWith('.css')
  ) {
    event.respondWith(
      fetch(event.request, { cache: 'no-store' }).catch(() => caches.match(event.request))
    );
    return;
  }
  event.respondWith(
    fetch(event.request).catch(() => caches.match(event.request))
  );
});
