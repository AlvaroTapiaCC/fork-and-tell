import { ApiError } from "./api.js";

export const FEED_STATES = Object.freeze({
  IDLE: "idle",
  LOADING: "loading",
  READY: "ready",
  OFFLINE: "offline",
  EMPTY: "empty",
  ERROR: "error",
});

function isUnauthorized(error) {
  return error instanceof ApiError && error.status === 401;
}

function isConnectivityFailure(error) {
  return error instanceof ApiError && (error.kind === "network" || error.status === 503);
}

function formatUpdatedAt(isoString) {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return "una fecha desconocida";
  }
  return new Intl.DateTimeFormat(undefined, { dateStyle: "long", timeStyle: "short" }).format(
    date,
  );
}

export function createFeedController({
  api,
  offlineFeed,
  onStateChange = () => {},
  onUnauthorized = () => {},
}) {
  let state;

  function transition(status, details) {
    state = Object.freeze({ status, ...details });
    onStateChange(state);
    return state;
  }

  function reset() {
    return transition(FEED_STATES.IDLE, { message: "", kind: "neutral" });
  }

  async function persistOffline(userId, userHandle, items) {
    try {
      await offlineFeed.save({
        userId,
        userHandle,
        items,
        fetchPhoto: (url) => api.fetchPhotoBlob(url),
      });
    } catch {
      // The offline copy is a convenience for the next visit; failing to
      // save it must not interrupt showing the live feed just fetched.
    }
  }

  async function showOfflineCopy(unavailableMessage) {
    const snapshot = await offlineFeed.getSnapshot();
    if (!snapshot) {
      return transition(FEED_STATES.ERROR, { message: unavailableMessage, kind: "error" });
    }
    return transition(FEED_STATES.OFFLINE, {
      items: snapshot.items,
      updatedAt: snapshot.updatedAt,
      userHandle: snapshot.userHandle,
      message: `Mostrando la copia guardada de ${snapshot.userHandle} del ${formatUpdatedAt(
        snapshot.updatedAt,
      )}. Podría estar desactualizada.`,
      kind: "neutral",
    });
  }

  async function load({ userId, userHandle }) {
    transition(FEED_STATES.LOADING, { message: "Cargando el feed…", kind: "neutral" });
    try {
      const page = await api.feed({ limit: 20 });
      if (page.items.length === 0) {
        await persistOffline(userId, userHandle, []);
        return transition(FEED_STATES.EMPTY, {
          message: "Todavía no hay reseñas para mostrar.",
          kind: "neutral",
        });
      }
      await persistOffline(userId, userHandle, page.items);
      return transition(FEED_STATES.READY, {
        items: page.items,
        message: `Se cargaron ${page.items.length} publicaciones.`,
        kind: "success",
      });
    } catch (error) {
      if (isUnauthorized(error)) {
        onUnauthorized(error);
        return state;
      }
      if (isConnectivityFailure(error)) {
        return showOfflineCopy(
          "No fue posible cargar el feed y no existe una copia guardada para este usuario.",
        );
      }
      return transition(FEED_STATES.ERROR, {
        message: "No fue posible cargar el feed. Vuelve a intentar.",
        kind: "error",
      });
    }
  }

  async function loadOfflineOnly() {
    transition(FEED_STATES.LOADING, { message: "Buscando una copia guardada…", kind: "neutral" });
    return showOfflineCopy("No hay conexión ni una copia guardada del feed.");
  }

  reset();

  return Object.freeze({
    get state() {
      return state;
    },
    load,
    loadOfflineOnly,
    reset,
  });
}
