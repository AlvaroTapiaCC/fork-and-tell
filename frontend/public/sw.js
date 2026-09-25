// Bump this on every deploy that changes cached assets. activate() uses it
// to drop caches from older versions.
const CACHE_VERSION = "app-shell-v6";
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
  return (
    url.pathname.startsWith("/assets/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/manifest.webmanifest"
  );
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

  // The server answers with `Vary: Origin`, and Vite marks the bundles as
  // `crossorigin`, so a strict match would miss them offline. These files
  // are identical for every origin, so the Vary header is safe to ignore.
  event.respondWith(
    caches.match(event.request, { ignoreVary: true }).then((cached) => {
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

function parsePushPayload(event) {
  if (!event.data) {
    return null;
  }
  try {
    return event.data.json();
  } catch {
    return null;
  }
}

self.addEventListener("push", (event) => {
  const payload = parsePushPayload(event);
  // A push with userVisibleOnly must always show something; a payload that
  // can't be read still gets a generic notification pointing at the feed.
  const title = payload?.title ?? "Fork & Tell";
  const options = {
    body: payload?.body ?? "Hay actividad nueva.",
    icon: "/icons/icon-192.png",
    data: { url: payload?.url ?? "/" },
  };
  if (payload?.reviewId) {
    // The same review never stacks two notifications on the device.
    options.tag = `review-${payload.reviewId}`;
  }
  event.waitUntil(self.registration.showNotification(title, options));
});

// Only same-origin paths inside the app are opened, so a crafted payload
// can't turn a notification into a link to another site.
function resolveAppUrl(url) {
  const resolved = new URL(url ?? "/", self.registration.scope);
  return resolved.href.startsWith(self.registration.scope) ? resolved.href : self.registration.scope;
}

async function openFromNotification(targetUrl) {
  const clients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  const existingClient = clients.find((client) => client.url.startsWith(self.registration.scope));
  if (!existingClient) {
    return self.clients.openWindow(targetUrl);
  }
  // The page moves to the review itself (see main.js). postMessage works
  // for uncontrolled windows too, unlike WindowClient.navigate().
  existingClient.postMessage({ type: "OPEN_REVIEW", url: targetUrl });
  try {
    return await existingClient.focus();
  } catch {
    return self.clients.openWindow(targetUrl);
  }
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(openFromNotification(resolveAppUrl(event.notification.data?.url)));
});
