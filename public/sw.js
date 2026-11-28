// Versioned per build: registered as /sw.js?v=<build id> (see ServiceWorkerRegister).
// A new deploy => new script URL => new worker => new cache; activate drops old ones.
const CACHE_PREFIX = "mutual-shell-";
const CACHE_VERSION = new URL(self.location.href).searchParams.get("v") || "dev";
const CACHE_NAME = CACHE_PREFIX + CACHE_VERSION;
const SHELL_URL = "/";
const OFFLINE_URL = "/offline.html";
const APP_SHELL_URLS = [
  "/",
  OFFLINE_URL,
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-512-maskable.png",
  "/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL_URLS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            // Includes the legacy unversioned "mutual-shell-v1".
            .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);

  // Never intercept or cache API responses (privacy-sensitive, Cache-Control: no-store).
  if (url.pathname.startsWith("/api/")) {
    return;
  }

  // Never cache remote profile images or Next image optimizer responses.
  if (url.origin !== self.location.origin || url.pathname.startsWith("/_next/image")) {
    return;
  }

  // Navigation requests: network-first. Only the "/" shell is ever stored (under one key,
  // ignoring query strings) and only used as an offline fallback; everything else -> offline page.
  if (request.mode === "navigate") {
    const isShell = url.pathname === SHELL_URL;
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (isShell && response.ok && !response.redirected) {
            const copy = response.clone();
            void caches.open(CACHE_NAME).then((cache) => cache.put(SHELL_URL, copy));
          }
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_NAME);
          const cached = isShell ? await cache.match(SHELL_URL) : undefined;
          return cached || (await cache.match(OFFLINE_URL)) || Response.error();
        }),
    );
    return;
  }

  // Cache static Next.js build assets, fonts, and local icons (cache-first).
  const isStaticAsset =
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/apple-touch-icon.png" ||
    url.pathname === OFFLINE_URL;

  if (!isStaticAsset) {
    return;
  }

  event.respondWith(
    caches.match(request, { cacheName: CACHE_NAME }).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response.ok) {
          const copy = response.clone();
          void caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      });
    }),
  );
});
