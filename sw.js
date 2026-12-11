/* ==========================================================================
   VICEL Finanzas — Service Worker
   Estrategia cache-first. Precacha recursos estáticos.
   Especificación 8.
   ========================================================================== */
const CACHE_NAME = "vicel-finanzas-v1";

const RECURSOS_ESTATICOS = [
  "./",
  "./index.html",
  "./css/style.css",
  "./js/config.js",
  "./js/db.js",
  "./js/auth.js",
  "./js/animations.js",
  "./js/app.js",
  "./manifest.json",
  // CDNs
  "https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/gsap.min.js",
  "https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/ScrollTrigger.min.js",
  "https://cdn.jsdelivr.net/npm/lenis@1.3.9/bundled/lenis.min.js",
  "https://unpkg.com/dexie@3.2.4/dist/dexie.mjs",
  "https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js",
  "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js",
  "https://cdnjs.cloudflare.com/ajax/libs/Sortable/1.15.0/Sortable.min.js",
  "https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,600;0,700;0,900;1,600&family=Public+Sans:wght@300;400;500;600&family=JetBrains+Mono:wght@400;600;700&display=swap",
  // Iconos
  "./icons/icon-192.svg",
  "./icons/icon-512.svg",
];

/* Dominios que siempre van a la red (Google APIs, etc.) */
const REDES_LIBRES = [
  "googleapis.com",
  "gstatic.com",
  "google.com",
  "accounts.google.com",
  "oauth2.googleapis.com",
  "www.googleapis.com",
  "storage.googleapis.com",
];

function esRedLibre(url) {
  return REDES_LIBRES.some((d) => url.includes(d));
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(RECURSOS_ESTATICOS);
    })
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      );
    })
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const url = event.request.url;

  // Siempre a la red para Google APIs y peticiones externas no cacheables
  if (esRedLibre(url)) {
    event.respondWith(fetch(event.request));
    return;
  }

  // Solo cachear peticiones GET
  if (event.request.method !== "GET") return;

  event.respondWith(
    caches.match(event.request).then((respuestaCache) => {
      if (respuestaCache) {
        // Respuesta desde caché, y actualiza en segundo plano
        fetch(event.request).then((res) => {
          if (res.ok) {
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, res));
          }
        }).catch(() => {});
        return respuestaCache;
      }
      // No está en caché: ir a la red y guardar
      return fetch(event.request).then((res) => {
        if (res.ok) {
          const resClone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, resClone));
        }
        return res;
      });
    })
  );
});
