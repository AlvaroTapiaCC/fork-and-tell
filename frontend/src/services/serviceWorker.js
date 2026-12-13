export const SERVICE_WORKER_PATH = "/sw.js";
export const SKIP_WAITING_MESSAGE = "SKIP_WAITING";
export const NAVIGATE_MESSAGE = "NAVIGATE";

export function isServiceWorkerSupported() {
  return typeof navigator !== "undefined" && "serviceWorker" in navigator;
}

export function getServiceWorkerRegistration() {
  if (!isServiceWorkerSupported()) {
    return Promise.resolve(null);
  }
  return navigator.serviceWorker.ready;
}

// Resolves with the registration and calls `onUpdateReady` whenever a new
// version finished installing and is waiting to take over.
export async function registerServiceWorker({ onUpdateReady }) {
  if (!isServiceWorkerSupported()) {
    return null;
  }
  const registration = await navigator.serviceWorker.register(SERVICE_WORKER_PATH);
  if (registration.waiting && navigator.serviceWorker.controller) {
    onUpdateReady(registration.waiting);
  }
  registration.addEventListener("updatefound", () => {
    const installingWorker = registration.installing;
    installingWorker?.addEventListener("statechange", () => {
      // Without a controller this is the first install, not an update.
      if (installingWorker.state === "installed" && navigator.serviceWorker.controller) {
        onUpdateReady(installingWorker);
      }
    });
  });
  return registration;
}
