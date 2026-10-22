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

export function useServiceWorker() {
  const navigate = useNavigate();
  const [waitingWorker, setWaitingWorker] = useState(null);

  useEffect(() => {
    if (!SHOULD_REGISTER_SERVICE_WORKER || !isServiceWorkerSupported()) {
      return undefined;
    }
    registerServiceWorker({ onUpdateReady: setWaitingWorker }).catch((error) =>
      console.error("Service worker registration failed", error),
    );

    // notificationclick asks an open window to move through the router
    // instead of reloading the page.
    const handleMessage = (event) => {
      if (event.data?.type === NAVIGATE_MESSAGE) {
        navigate(event.data.url);
      }
    };
    // Once the new worker takes over, reload so the whole page comes from
    // one build only.
    let isReloading = false;
    const handleControllerChange = () => {
      if (!isReloading) {
        isReloading = true;
        window.location.reload();
      }
    };
    navigator.serviceWorker.addEventListener("message", handleMessage);
    navigator.serviceWorker.addEventListener("controllerchange", handleControllerChange);
    return () => {
      navigator.serviceWorker.removeEventListener("message", handleMessage);
      navigator.serviceWorker.removeEventListener("controllerchange", handleControllerChange);
    };
  }, [navigate]);

  const applyUpdate = () => waitingWorker?.postMessage(SKIP_WAITING_MESSAGE);
  return { isUpdateReady: Boolean(waitingWorker), applyUpdate };
}
