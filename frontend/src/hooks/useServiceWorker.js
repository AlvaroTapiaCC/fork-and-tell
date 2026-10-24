import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import {
  NAVIGATE_MESSAGE,
  SKIP_WAITING_MESSAGE,
  isServiceWorkerSupported,
  registerServiceWorker,
} from "../services/serviceWorker.js";

// The service worker only exists in the production build: the Vite dev server
// serves modules that are never precached.
const SHOULD_REGISTER_SERVICE_WORKER = import.meta.env.PROD;

// The browser only looks for a new sw.js when the app is (re)loaded, and an
// installed iPhone app is resumed from the background, not reloaded. So the
// app also asks when it comes back to the foreground and, while it is open,
// every few minutes. Each check downloads only sw.js (a few KB).
const UPDATE_CHECK_INTERVAL_MS = 5 * 60 * 1000;

export function useServiceWorker() {
  const navigate = useNavigate();
  const [waitingWorker, setWaitingWorker] = useState(null);

  useEffect(() => {
    if (!SHOULD_REGISTER_SERVICE_WORKER || !isServiceWorkerSupported()) {
      return undefined;
    }
    let registration = null;
    registerServiceWorker({ onUpdateReady: setWaitingWorker })
      .then((newRegistration) => {
        registration = newRegistration;
      })
      .catch((error) => console.error("Service worker registration failed", error));

    const checkForUpdate = () => {
      if (registration && document.visibilityState === "visible" && navigator.onLine) {
        registration.update().catch(() => {
          // A failed check is retried at the next one; nothing to tell the user.
        });
      }
    };
    const updateInterval = window.setInterval(checkForUpdate, UPDATE_CHECK_INTERVAL_MS);
    document.addEventListener("visibilitychange", checkForUpdate);

    // notificationclick asks an open window to move through the router
    // instead of reloading the page.
    const handleMessage = (event) => {
      if (event.data?.type === NAVIGATE_MESSAGE) {
        navigate(event.data.url);
      }
    };
    // Once a new worker replaces the old one, reload so the whole page comes
    // from one build only. On the very first visit there is no old worker:
    // the first one claims the page it already loaded, and reloading then
    // would only flash the screen white.
    const wasControlled = Boolean(navigator.serviceWorker.controller);
    let isReloading = false;
    const handleControllerChange = () => {
      if (wasControlled && !isReloading) {
        isReloading = true;
        window.location.reload();
      }
    };
    navigator.serviceWorker.addEventListener("message", handleMessage);
    navigator.serviceWorker.addEventListener("controllerchange", handleControllerChange);
    return () => {
      window.clearInterval(updateInterval);
      document.removeEventListener("visibilitychange", checkForUpdate);
      navigator.serviceWorker.removeEventListener("message", handleMessage);
      navigator.serviceWorker.removeEventListener("controllerchange", handleControllerChange);
    };
  }, [navigate]);

  const applyUpdate = () => waitingWorker?.postMessage(SKIP_WAITING_MESSAGE);
  return { isUpdateReady: Boolean(waitingWorker), applyUpdate };
}
