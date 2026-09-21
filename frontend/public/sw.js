// Bump this on every deploy that changes cached assets. activate() uses it
// to drop caches from older versions.
const CACHE_VERSION = "app-shell-v2";
const APP_SHELL_URLS = ["/", "/index.html", "/manifest.webmanifest"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => cache.addAll(APP_SHELL_URLS)),
  );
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

// Authenticated JSON from /api/* must never be cached here: Cache Storage
// is only for the static app shell, per the offline-data separation the
// entrega requires (IndexedDB owns the feed).
function isApiRequest(url) {
  return url.pathname.startsWith("/api/");
}

self.addEventListener("fetch", (event) => {
  const requestUrl = new URL(event.request.url);
  if (event.request.method !== "GET" || requestUrl.origin !== self.location.origin) {
    return;
  }
  if (isApiRequest(requestUrl)) {
    return;
  }

  if (isNavigationRequest(event.request)) {
    event.respondWith(
      fetch(event.request).catch(() => caches.match("/index.html")),
    );
    return;
  }

  // Static assets (including Vite's hashed build files) are cached the
  // first time they are fetched, so a later offline visit can reuse them
  // without needing to know their hashed names ahead of time.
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
