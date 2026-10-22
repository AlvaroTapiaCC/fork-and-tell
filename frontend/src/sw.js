// The build (vite.config.js) replaces both placeholders: the cache version is
// a hash of the build's file list, and the list holds every hashed bundle.
const CACHE_VERSION = self.__CACHE_VERSION;
const BUILD_URLS = self.__PRECACHE_URLS;
// Files with stable names are listed by hand: those of public/, and the
// shell itself, which Vite emits after the hook that builds BUILD_URLS.
const STATIC_URLS = [
  "/",
  "/index.html",
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
];
const SHELL_URL = "/index.html";
const NAVIGATE_MESSAGE = "NAVIGATE";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => cache.addAll([...STATIC_URLS, ...BUILD_URLS])),
  );
});

// Dropping every other cache on activation is what keeps two builds from
// mixing: the new worker only ever answers with files of its own build.
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((cacheNames) =>
        Promise.all(
          cacheNames
            .filter((cacheName) => cacheName !== CACHE_VERSION)
            .map((cacheName) => caches.delete(cacheName)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

// A new service worker waits until the user accepts the update instead of
// taking over immediately, so a tab never runs half-old, half-new code.
self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

// Only static files are served from Cache Storage. Everything else the
// gateway proxies (/api/*, /healthz, /docs) must always reach the network:
// authenticated JSON belongs in IndexedDB, never in Cache Storage.
function isStaticAsset(url) {
  return url.pathname.startsWith("/assets/") || url.pathname.startsWith("/icons/");
}

self.addEventListener("fetch", (event) => {
  const requestUrl = new URL(event.request.url);
  if (event.request.method !== "GET" || requestUrl.origin !== self.location.origin) {
    return;
  }

  // Every route of the single page app is answered by the same shell; offline
  // it comes from the cache, so a deep URL still opens its view.
  if (event.request.mode === "navigate") {
    event.respondWith(fetch(event.request).catch(() => caches.match(SHELL_URL)));
    return;
  }

  if (!isStaticAsset(requestUrl)) {
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cached) => cached ?? fetch(event.request)),
  );
});

self.addEventListener("push", (event) => {
  if (!event.data) {
    return;
  }
  const payload = event.data.json();
  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: "/icons/icon-192.png",
      data: { url: payload.url },
    }),
  );
});

// The app is a single page: an open window navigates through its router
// (it listens for NAVIGATE), and a closed app opens directly on the deep URL,
// which the gateway answers with the same shell.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = event.notification.data?.url ?? "/";

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      const appClient = clients.find((client) => new URL(client.url).origin === self.location.origin);
      if (appClient) {
        appClient.postMessage({ type: NAVIGATE_MESSAGE, url: targetUrl });
        return appClient.focus();
      }
      return self.clients.openWindow(targetUrl);
    }),
  );
});
