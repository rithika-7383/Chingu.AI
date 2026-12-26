/*
 * Chingu.AI Service Worker
 * SAFE CACHING POLICY:
 * - Caches ONLY public static shell assets (HTML, icons, manifest).
 * - NEVER caches private medical data, API responses, reports, medicines, or emergency endpoints.
 */

const CACHE_NAME = "chingu-ai-shell-v2";
const STATIC_ASSETS = ["/", "/manifest.webmanifest", "/icon.svg", "/favicon.svg"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);

  if (
    request.method !== "GET" ||
    url.origin !== self.location.origin ||
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/doctors") ||
    url.pathname.startsWith("/appointments") ||
    url.pathname.startsWith("/home-visits") ||
    url.pathname.startsWith("/emergency") ||
    url.pathname.startsWith("/analyze-") ||
    url.pathname.startsWith("/organize-") ||
    url.pathname.startsWith("/chat") ||
    url.pathname.startsWith("/health")
  ) {
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(() => caches.match("/")));
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => cached || fetch(request))
  );
});
