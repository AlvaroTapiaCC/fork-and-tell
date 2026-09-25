import { ApiError } from "./api.js";

export const PUSH_STATES = Object.freeze({
  UNSUPPORTED: "unsupported",
  CHECKING: "checking",
  DEFAULT: "default",
  GRANTED_UNSUBSCRIBED: "granted-unsubscribed",
  SUBSCRIBING: "subscribing",
  PENDING_REGISTRATION: "pending-registration",
  ACTIVE: "active",
  DENIED: "denied",
  ERROR: "error",
});

const MESSAGES = Object.freeze({
  [PUSH_STATES.UNSUPPORTED]: "Este navegador no admite notificaciones push.",
  [PUSH_STATES.CHECKING]: "Comprobando el estado de las notificaciones…",
  [PUSH_STATES.DEFAULT]: "Activa las notificaciones para enterarte de nuevas reseñas.",
  [PUSH_STATES.GRANTED_UNSUBSCRIBED]: "Permiso concedido. Falta crear la suscripción.",
  [PUSH_STATES.SUBSCRIBING]: "Creando la suscripción Push…",
  [PUSH_STATES.PENDING_REGISTRATION]: "Suscripción creada. Registrándola en el backend…",
  [PUSH_STATES.ACTIVE]: "Las notificaciones están activas en esta instalación.",
  [PUSH_STATES.DENIED]: "Rechazaste el permiso de notificaciones. Puedes seguir usando la app.",
});

const UNCONFIRMED_MESSAGE =
  "Esta instalación tiene una suscripción que el backend no ha confirmado. " +
  "Presiona «Activar notificaciones» para registrarla.";
const LOOKUP_FAILED_MESSAGE =
  "No fue posible confirmar la suscripción con el backend. Vuelve a intentar.";

// The VAPID public key travels as URL-safe base64; PushManager.subscribe
// needs it as the raw bytes of the application server key. `atob` is a
// global in both the browser and Node, unlike `window.atob`.
function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = atob(base64);
  return Uint8Array.from([...rawData].map((character) => character.charCodeAt(0)));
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
  // Resolves to an active registration; needed to create a subscription.
  getServiceWorkerRegistration,
  // Resolves to the current registration or null without waiting for one to
  // activate, so reading or removing a subscription never hangs logout.
  getExistingServiceWorkerRegistration = getServiceWorkerRegistration,
  isSupported = defaultIsSupported,
  getPermission = () => Notification.permission,
  requestPermission = () => Notification.requestPermission(),
  onStateChange = () => {},
}) {
  let state;

  function transition(status, details = {}) {
    state = Object.freeze({ status, message: MESSAGES[status], busy: false, ...details });
    onStateChange(state);
    return state;
  }

  async function currentSubscription() {
    const registration = await getExistingServiceWorkerRegistration();
    return registration ? registration.pushManager.getSubscription() : null;
  }

  // A subscription in the browser is not proof that the backend knows about
  // it (the registration may have failed, or it may belong to another
  // account that used this installation), so ACTIVE is only reported after
  // the backend confirms it for the current session.
  async function refresh() {
    if (!isSupported()) {
      return transition(PUSH_STATES.UNSUPPORTED);
    }
    const permission = getPermission();
    if (permission === "denied") {
      return transition(PUSH_STATES.DENIED);
    }
    if (permission === "default") {
      return transition(PUSH_STATES.DEFAULT);
    }
    transition(PUSH_STATES.CHECKING, { busy: true });
    try {
      const subscription = await currentSubscription();
      if (!subscription) {
        return transition(PUSH_STATES.GRANTED_UNSUBSCRIBED);
      }
      const { active } = await api.lookupPushSubscription(subscription.endpoint);
      return active
        ? transition(PUSH_STATES.ACTIVE)
        : transition(PUSH_STATES.PENDING_REGISTRATION, { message: UNCONFIRMED_MESSAGE });
    } catch {
      return transition(PUSH_STATES.ERROR, { message: LOOKUP_FAILED_MESSAGE });
    }
  }

  async function subscribeAndRegister() {
    transition(PUSH_STATES.SUBSCRIBING, { busy: true });
    let subscription;
    try {
      const registration = await getServiceWorkerRegistration();
      subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        const { public_key: publicKey } = await api.pushPublicKey();
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey),
        });
      }
    } catch (error) {
      const message =
        error instanceof ApiError
          ? `No fue posible crear la suscripción: ${error.message}`
          : "No fue posible crear la suscripción. Vuelve a intentar.";
      return transition(PUSH_STATES.ERROR, { message });
    }

    transition(PUSH_STATES.PENDING_REGISTRATION, { busy: true });
    try {
      await api.registerPushSubscription(subscription.toJSON());
      return transition(PUSH_STATES.ACTIVE);
    } catch (error) {
      const message =
        error instanceof ApiError
          ? `No fue posible registrar la suscripción: ${error.message}`
          : "No fue posible registrar la suscripción. Vuelve a intentar.";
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
    const subscription = await currentSubscription();
    if (!subscription) {
      return;
    }
    try {
      await api.deletePushSubscription(subscription.endpoint);
    } catch {
      // Logout must proceed even if the backend is unreachable right now;
      // the browser-side unsubscribe below still stops local notifications.
    }
    await subscription.unsubscribe();
  }

  // Used when the backend reports there is no session (it expired or was
  // revoked) and the backend row can no longer be deleted. Unsubscribing
  // makes the push service answer 404/410 on the next delivery, which in
  // turn makes the backend delete the orphaned row.
  async function discardInstallationSubscription() {
    if (!isSupported()) {
      return;
    }
    try {
      const subscription = await currentSubscription();
      await subscription?.unsubscribe();
    } catch {
      // Nothing else to do: without a session the backend cannot be told.
    }
  }

  return Object.freeze({
    get state() {
      return state;
    },
    refresh,
    enable,
    disableForLogout,
    discardInstallationSubscription,
  });
}
