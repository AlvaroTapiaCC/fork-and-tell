import { ApiError } from "./apiClient.js";

export const PUSH_STATES = Object.freeze({
  UNSUPPORTED: "unsupported",
  // iOS only offers Web Push to apps added to the home screen.
  NEEDS_INSTALL: "needs-install",
  DEFAULT: "default",
  GRANTED_UNSUBSCRIBED: "granted-unsubscribed",
  SUBSCRIBING: "subscribing",
  ACTIVE: "active",
  DENIED: "denied",
  ERROR: "error",
});

const MESSAGES = Object.freeze({
  [PUSH_STATES.UNSUPPORTED]: "Este navegador no admite notificaciones push.",
  [PUSH_STATES.NEEDS_INSTALL]:
    "En iPhone, las notificaciones solo funcionan con la app instalada: en Safari toca Compartir → Agregar a inicio y abre Fork & Tell desde su ícono.",
  [PUSH_STATES.DEFAULT]: "Activa las notificaciones para enterarte de la actividad de quienes sigues.",
  [PUSH_STATES.GRANTED_UNSUBSCRIBED]: "Permiso concedido. Falta crear la suscripción.",
  [PUSH_STATES.SUBSCRIBING]: "Creando y registrando la suscripción…",
  [PUSH_STATES.ACTIVE]: "Las notificaciones están activas en este dispositivo.",
  [PUSH_STATES.DENIED]: "Rechazaste el permiso de notificaciones. Puedes seguir usando la app.",
});

// The VAPID public key travels as URL-safe base64; PushManager.subscribe
// needs it as the raw bytes of the application server key. `atob` is a
// global in both the browser and Node, unlike `window.atob`.
function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = atob(base64);
  return Uint8Array.from([...rawData].map((character) => character.charCodeAt(0)));
}

// An iPhone or iPad (iPadOS reports itself as a Mac with touch) where the app
// runs in a Safari tab instead of standalone, from the home screen.
function defaultNeedsHomeScreenInstall() {
  if (typeof navigator === "undefined" || typeof window === "undefined") {
    return false;
  }
  const isAppleMobile =
    /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isStandalone = navigator.standalone === true || window.matchMedia?.("(display-mode: standalone)").matches;
  return isAppleMobile && !isStandalone;
}

function defaultIsSupported() {
  return (
    typeof navigator !== "undefined" &&
    "serviceWorker" in navigator &&
    typeof window !== "undefined" &&
    "PushManager" in window &&
    typeof Notification !== "undefined"
  );
}

export function createPushController({
  api,
  getServiceWorkerRegistration,
  isSupported = defaultIsSupported,
  needsHomeScreenInstall = defaultNeedsHomeScreenInstall,
  getPermission = () => Notification.permission,
  requestPermission = () => Notification.requestPermission(),
  onStateChange = () => {},
}) {
  let state;

  function transition(status, details = {}) {
    state = Object.freeze({ status, message: MESSAGES[status], ...details });
    onStateChange(state);
    return state;
  }

  async function refresh() {
    if (!isSupported()) {
      return transition(needsHomeScreenInstall() ? PUSH_STATES.NEEDS_INSTALL : PUSH_STATES.UNSUPPORTED);
    }
    const permission = getPermission();
    if (permission === "denied") {
      return transition(PUSH_STATES.DENIED);
    }
    if (permission === "default") {
      return transition(PUSH_STATES.DEFAULT);
    }
    const registration = await getServiceWorkerRegistration();
    const subscription = registration && (await registration.pushManager.getSubscription());
    return transition(subscription ? PUSH_STATES.ACTIVE : PUSH_STATES.GRANTED_UNSUBSCRIBED);
  }

  async function subscribeAndRegister() {
    transition(PUSH_STATES.SUBSCRIBING);
    try {
      const registration = await getServiceWorkerRegistration();
      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        const { public_key: publicKey } = await api.push.publicKey();
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey),
        });
      }
      await api.push.register(subscription.toJSON());
      return transition(PUSH_STATES.ACTIVE);
    } catch (error) {
      const message =
        error instanceof ApiError
          ? `No fue posible registrar la suscripción: ${error.message}`
          : "No fue posible activar las notificaciones. Vuelve a intentar.";
      return transition(PUSH_STATES.ERROR, { message });
    }
  }

  async function enable() {
    if (!isSupported()) {
      return refresh();
    }
    const permission = getPermission();
    if (permission === "denied") {
      return refresh();
    }
    // The permission dialog only appears here, as a direct result of this
    // explicit button press, and only when there is no decision yet.
    if (permission === "default") {
      const decision = await requestPermission();
      if (decision !== "granted") {
        return refresh();
      }
    }
    return subscribeAndRegister();
  }

  async function disableForLogout() {
    if (!isSupported()) {
      return;
    }
    const registration = await getServiceWorkerRegistration();
    const subscription = registration && (await registration.pushManager.getSubscription());
    if (!subscription) {
      return;
    }
    try {
      await api.push.remove(subscription.endpoint);
    } catch {
      // Logout must proceed even if the backend is unreachable right now;
      // the browser-side unsubscribe below still stops local notifications.
    }
    await subscription.unsubscribe();
  }

  return Object.freeze({
    get state() {
      return state;
    },
    refresh,
    enable,
    disableForLogout,
  });
}
