// Bump this on every deploy that changes cached assets. activate() uses it
// to drop caches from older versions.
const CACHE_VERSION = "app-shell-v3";
const APP_SHELL_URLS = [
  "/",
  "/index.html",
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
];

// Vite renames the JS and CSS bundles on every build, so their URLs are read
// from the cached index.html instead of being listed here. Without this the
// bundles would only be cached on a later visit, and an offline reopening
// right after installing the app would load an empty shell.
async function cacheAppShell() {
  const cache = await caches.open(CACHE_VERSION);
  await cache.addAll(APP_SHELL_URLS);
  const shellHtml = await (await cache.match("/index.html")).text();
  const bundleUrls = shellHtml.match(/\/assets\/[^"']+/g) ?? [];
  await cache.addAll(bundleUrls);
}

self.addEventListener("install", (event) => {
  event.waitUntil(cacheAppShell());
});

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

// A new service worker waits until this message arrives instead of taking
// over immediately, so a tab never runs half-old, half-new app shell code.
self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

function isNavigationRequest(request) {
  return request.mode === "navigate";
}

// Only static files are served from Cache Storage. Everything else the
// gateway proxies (/api/*, /healthz, /docs) must always reach the network:
// authenticated JSON belongs in IndexedDB, and a cached /healthz would report
// a backend that is no longer there.
function isStaticAsset(url) {
  return url.pathname.startsWith("/assets/") || url.pathname.startsWith("/icons/");
}

self.addEventListener("fetch", (event) => {
  const requestUrl = new URL(event.request.url);
  if (event.request.method !== "GET" || requestUrl.origin !== self.location.origin) {
    return;
  }

  if (isNavigationRequest(event.request)) {
    event.respondWith(
      fetch(event.request).catch(() => caches.match("/index.html")),
    );
    return;
  }

  if (!isStaticAsset(requestUrl)) {
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) {
        return cached;
      }
      return fetch(event.request).then((response) => {
        if (response.ok) {
          const responseCopy = response.clone();
          caches.open(CACHE_VERSION).then((cache) => cache.put(event.request, responseCopy));
        }
        return response;
      });
    }),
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
      data: { url: payload.url },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = event.notification.data?.url;
  if (!targetUrl) {
    return;
  }

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clients) => {
        const existingClient = clients.find((client) => {
          const clientPath = new URL(client.url).pathname;
          return clientPath === "/" || clientPath.startsWith("/reviews/");
        });
        if (existingClient) {
          return existingClient.focus().then((focused) => focused.navigate(targetUrl));
        }
        return self.clients.openWindow(targetUrl);
      }),
  );
});
